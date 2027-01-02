"use client";
/* ADM-COLAS (Super Admin.dc.html secColas / qDetail): todo lo que espera una decisión de una persona. Lista de
   QueueCard (la más vieja contra su plazo primero), detalle al lado (≥ 1200) o a pantalla completa, confirmación con
   motivo (ReasonConfirm). El servidor decide qué ve y qué puede decidir cada quien. */
import { elegirCausa, FIJO } from "@/lib/causa-oculto";
import { textoGarantia } from "@/lib/garantia-texto";
import { conRedAdm } from "@/lib/con-red";
import { verAviso } from "@/lib/ver-aviso";
import { previoNegocio, previoVivas } from "./previo-negocio";
import { MOTIVOS_TRASPASO, motivoTraspaso } from "@/lib/traspaso-motivos";
import { refrescar } from "@/lib/nativo/senal";
import { useAncho } from "@/app/_ancho/Ancho";
import * as UI from "@tolatino/ui";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ComponentType, type ReactNode } from "react";
import type { Caso, CasoLista } from "@/lib/admin-colas";
import type { OpcionDev } from "@/lib/boletos-devolucion-equipo";
import { fechaDeIso, fechaTecleada } from "@/lib/admin-alcohol-comun";
import { PERMISO_ETIQ } from "@/lib/catalogo-sub-comun";
import { estadoNombre } from "@/lib/estados";
import { LIC_MOTIVO, LIC_SIN_VENC, NOTA_USDOT } from "@/lib/licencias-comun";
import { COLAS, ORDEN_COLAS, textoCola, type Cola } from "@/lib/colas";
import { motivoAyuda, quiereAyuda, rubroMotivo } from "@/lib/ayuda-motivos";
import { esMotivoEntrar, MOTIVOS_ENTRAR } from "@/lib/no-pude-entrar-texto";
import { cuerpoComunidad, tituloComunidad, retenerAcc } from "./ColasComunidad";
import { cuerpoEventos, tituloEventos } from "./ColasEventos";
import { cuerpoParada, tituloParada } from "./ColasParada";
import { cuerpoDrive, tituloDrive } from "./ColasDrive";
import { cuerpoVelorio, tituloVelorio } from "./ColasVelorio";
import { cuerpoReportes, tituloReportes } from "./ColasReportes";
import { cuerpoDerechos, tituloDerechos } from "./ColasDerechos";
import { cuerpoPlan, filaPlan, tituloPlan } from "./ColasPlan";
import { cuerpoAlcohol, tituloAlcohol } from "./ColasAlcohol";
import type { FusionConDinero } from "@/lib/datos/fusion-dinero";
import { CuentasFusion, FusionesConDinero, resumenFusionB } from "./ColasFusion";
import { dlvResolver } from "./acciones-repartidores";
import { especialidadVerificar } from "./acciones-negocios";
import { asignarCaso, colaVisibilidad, equipoDeCola, feriadoEquipo, quitarFeriadoEquipo, tomarLote } from "./acciones-colas";
import type { AjustesColas } from "@/lib/admin-colas";
import { hojaEt, useE2 } from "./idioma-admin";

import { crearSemilla,
 decidirCambio, decidirLicencia, inspeccionAvisada, decidirMedios, decidirVideo, decidirNuevo, decidirRec, decidirReclamo, decidirRep, decidirSop, reponerSop, decidirSello, tomarCaso, tomarSiguiente, chatOcultarMensaje, decidirChat, decidirDisputa, decidirRenta, decidirMano, decidirReclamoDev, contestarSaludCaso, decidirNoche, decidirEstafa, pausaEstafa, decidirVivienda, decidirTextoVivienda, type ResAdm, verNinoCaso } from "./acciones-colas";
import { compaHilo } from "./acciones-compa";
import { botonRetirar } from "./retirar-pedido";
import { verFotosSalud } from "./acciones-sistema";
import { hojaAbrir, NOTA_ABIERTO, NOTA_RESERVADO, RENOVAR } from "./Reservado";
import type { ClaseCaso } from "@/lib/delicado-equipo";
import { copilotoSugerir } from "./acciones-copiloto";
import type { BorradorCopiloto } from "@/lib/compa/copiloto";
import { uuid } from "@/lib/uuid";
import { hoyEn } from "@/lib/fecha-local";
import { useAhora } from "@/lib/ahora";
import { fechaEn } from "@/lib/zona";
import { cajaDinero, textoDeCentavos, usd as usdC } from "@/lib/dinero-comun";
import { horasTxt } from "@/lib/plazo-txt";
import { precioCitaL } from "@/lib/oficios-texto";

import { tec } from "@/lib/tec";
import { fotoFondo } from "@tolatino/ui";
import { horaAdmin, horaLugar } from "@/lib/hora-admin";
import { MOTIVOS_VIDEO } from "@/lib/video-motivos";
import { hayDelMes } from "@/lib/ayuda-plan-txt";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"QueueCard" | "AdminNote" | "AdminList" | "ReasonConfirm" | "Button" | "Pager", ComponentType<any>>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Icono = UI.Icon as ComponentType<any>;
export const PLANT = (E2: EF): Record<"selloNo" | "selloInfo" | "biz" | "hide" | "keep" | "foto" | "video", string[]> => ({
  selloNo: [E2("La dirección no coincide con la página", "The address doesn't match the page"), E2("No pudimos confirmar que representas el negocio", "We couldn't confirm you represent the business"), E2("Las fotos no son del local", "The photos aren't of the location"), E2("El nombre puede confundirse con otro negocio", "The name could be confused with another business")],
  selloInfo: [E2("Mándanos una foto de la fachada con el letrero", "Send us a photo of the storefront with the sign"), E2("Confírmanos el teléfono fijo del local", "Confirm the location's landline number"), E2("Dinos en qué horario podemos llamar", "Tell us what hours we can call")],
  biz: [E2("Varios reportes coinciden", "Several reports match"), E2("El negocio no responde a To’Latino", "The business doesn't respond to To’Latino"), E2("Datos de contacto falsos", "Fake contact details"), E2("Se resolvió con el dueño", "Resolved with the owner")],
  hide: [E2("Tiene datos personales", "Contains personal data"), E2("Ofensiva o discriminatoria", "Offensive or discriminatory"), E2("No fue cliente: sin transacción", "Not a customer: no transaction"), E2("Spam o publicidad", "Spam or advertising"), E2("Amenaza o acoso", "Threat or harassment")],
  keep: [E2("No rompe las reglas del barrio", "Doesn't break the neighborhood rules"), E2("Es una opinión sobre el servicio", "It's an opinion about the service"), E2("El reporte no trae evidencia", "The report has no evidence")],
  foto: [E2("No es de este negocio", "Not from this business"), E2("Contenido inapropiado", "Inappropriate content"), E2("Muestra datos personales", "Shows personal data"), E2("Es publicidad o spam", "It's advertising or spam")],
  video: MOTIVOS_VIDEO.map((m) => E2(m.es, m.en)),
});
/* 9f-4 · Las plantillas en los dos idiomas: PLANT(E2) las da con el E2 de quien las muestra; plantE(E2) es lo mismo con el nombre de siempre. */
type EF = (es: string, en: string) => string;
export const plantE = (E2: EF): ReturnType<typeof PLANT> => PLANT(E2);

/* 9c · El ancho sin salto al cargar (arranca con la estimación del servidor): app/_ancho/Ancho.tsx. */
export { useAncho };

const CAMBIO_NEG = (E2: EF): Record<string, string> => ({
  mergeBiz: E2("Fusionar negocios", "Merge businesses"), changeCategory: E2("Cambio de categoría", "Category change"),
  transferOwner: E2("Transferir dueño", "Transfer owner")
});
/* AYUDA_DE y MOTIVO_RESENA de lib/colas.ts (el servidor los usa en español) con su inglés: los mismos textos en español, por E2. */
/* Dónde está el texto que el repaso de vivienda justa marcó (lib/vivienda-textos.ts › FUENTE_L, con su inglés). */
const FUENTE_VJ = (E2: EF): Record<string, string> => ({
  item: E2("Lo que vende", "What they sell"), about: E2("Quiénes somos", "About us"), post: E2("Novedades", "Updates"), coupon: E2("Cupón", "Coupon"), reply: E2("Respuesta a una reseña", "Reply to a review"),
  bio: E2("Presentación de una persona del equipo", "Team member intro"), section: E2("Categoría de su página", "Section of their page"), note: E2("Lo que El Compa dice por el negocio", "What El Compa says for the business"),
});
const AYUDA_DE_L = (E2: EF): Record<string, string> => ({
  appointment: E2("Ayuda con una cita", "Help with an appointment"), hold: E2("Ayuda con una compra", "Help with a purchase"),
  market_order: E2("Ayuda con un pedido del mercado", "Help with a market order"), party: E2("Ayuda con una fiesta", "Help with a party"),
  trip: E2("Ayuda con un viaje", "Help with a trip"), night: E2("Ayuda con la noche", "Help with a night out"),
  enrollment: E2("Ayuda con una inscripción", "Help with an enrollment"), visit: E2("Ayuda con una visita", "Help with a visit"),
  order: E2("Ayuda con un pedido", "Help with an order"), tickets: E2("Ayuda con una orden de boletos", "Help with a ticket order")
});
const MOTIVO_RESENA_L = (E2: EF): Record<string, string> => ({
  fake: E2("Reseña falsa", "Fake review"), off: E2("Ofensiva", "Offensive"), pii: E2("Datos personales", "Personal data"),
  spam: E2("Spam o publicidad", "Spam or advertising"), coi: E2("La escribió el dueño o la competencia", "Written by the owner or a competitor"),
  otro: E2("Otro motivo", "Other reason"), negocio: E2("El negocio pidió revisarla", "The business asked for a review")
});
/* A quién le llega lo que se escribe en la nota (lo prueba el servidor, no el nombre de la acción): "persona" = se le manda a la persona o al negocio (aviso) o lo ve
   en su pantalla; "interna" = solo queda en la auditoría o en una nota del equipo; "banco" = se envía al banco en una disputa. Cada Confirmar lo dice (guardián notaDiceAQuien). */
export type NotaPara = "persona" | "interna" | "banco";
export type Confirmar = { titulo: string; nota: NotaPara; sub?: string; plantillas?: string[]; peligro?: boolean; cta?: string; ini?: string; elegir?: { label: string; items: { k: string; l: string; dice?: string /* lo que pasa si se elige: se lee en la nota de la hoja, antes de confirmar */ }[]; ini?: string; multi?: boolean /* varias casillas: `elegido` llega como «h,n» (vacío = ninguna, válido) */ }; previo?: (elegido: string | null) => Promise<string | null> /* S-46 · lo que va a pasar con esta elección (a cuántos y cuánto): se lee del servidor y se enseña ANTES de poder confirmar */; textoSi?: string /* A-1 · el texto solo hace falta con esta elección («Otro motivo»); con las demás puede quedar vacío */; valor?: { fecha?: boolean /* CA-7a · MM/DD/AAAA: pone las barras y abre el teclado de números */; k: string; ini: string; area?: boolean; max: number; solo?: string /* solo se pide con esta elección */; dinero?: boolean /* dólares: el campo va bajo el título (ReasonConfirm `amount`), teclado decimal y sin contador */; hasta?: number /* S-86 · un monto de $0 a estos centavos, con el campo de dinero del sistema */; signo?: boolean /* con «dinero»: el monto puede ser negativo (el teclado decimal del iPhone no trae «-») */ }; valor2?: { k: string; ini: string; max: number; ph?: string } /* un segundo dato corto (la referencia de un crédito) */; elegir2?: (elegido: string | null) => { label: string; items: { k: string; l: string }[] } | null /* una segunda elección, obligatoria cuando sale (p. ej. qué pasa con las reservas al suspender): llega como `otro` */; hacer: (motivo: string, elegido: string | null, valor: string, valor2: string, otro: string | null) => Promise<ResAdm> };

/* Confirmación con motivo (patrón 2ao): ReasonConfirm, con elección y, si hace falta, el campo del valor nuevo. */
/* Una sola cabecera por vista (guardián unaCabeceraPorVista): la hoja trae la suya y, si actúa sobre algo (un negocio, una persona, un pedido…), `objeto` lo nombra
   en su rótulo: «CONFIRMAR · <objeto>». Sin eso, con el encabezado del detalle fuera, se podría confirmar sin ver a quién afecta. */
type DatosHoja = { c: Confirmar; onBack: () => void; onDone: (r: ResAdm) => void; desk: boolean; objeto?: string };
export function ConfirmarMotivo(p: DatosHoja) { return <HojaMotivo {...p} key={p.c.titulo} />; } // otra confirmación (el segundo paso de «soltar») nace limpia, sin lo escrito en la de antes
function HojaMotivo({ c: c0, onBack, onDone, desk, objeto }: DatosHoja) {
  const alDia = useRouter(); // S-141 · volver después de un «no» trae el caso como está ahora, no como se abrió
  const { E2 } = useE2();
  // C-002 · `elegir.ini`: una elección que ya viene marcada (p. ej. «Devolver lo que no se usó», encendido de entrada); se puede cambiar.
  const [motivo, setMotivo] = useState(c0.ini ?? ""), [elegido, setElegido] = useState<string | null>(c0.elegir?.ini ?? null), [valor, setValor] = useState(c0.valor?.ini ?? ""), [valor2, setValor2] = useState(c0.valor2?.ini ?? "");
  // S-46 · Por seguridad el negocio lee una frase fija: lo que se escribe queda para el equipo.
  const c: Confirmar = c0.nota === "persona" && elegido === "seguridad" ? { ...c0, nota: "interna", sub: `${FIJO(E2)} ${E2("Queda en la auditoría.", "It stays in the audit log.")}` } : c0;
  const [pend, start] = useTransition(), [err, setErr] = useState<string | null>(null);
  // Seguridad · S-99 · Si el caso reservado se cerró mientras se escribía, se abre otra vez aquí mismo: esta hoja sigue debajo con todo lo escrito.
  const [abre, setAbre] = useState<{ clase: ClaseCaso; id: string } | null>(null);
  const [previo, setPrevio] = useState<{ de: string | null; t: string | null; mal?: boolean } | null>(null), leer = c.previo;
  useEffect(() => {
    if (!leer) return;
    let vivo = true;
    leer(elegido).then((t) => { if (vivo) setPrevio({ de: elegido, t }); }, () => { if (vivo) setPrevio({ de: elegido, t: null, mal: true }); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se lee otra vez solo al elegir otra cosa
  }, [elegido]);
  const sinPrevio = !!leer && (previo?.de !== elegido || !!previo.mal);
  const [otro, setOtro] = useState<string | null>(null), otra = sinPrevio ? null : c.elegir2?.(elegido) ?? null;
  const pideValor = !!c.valor && (!c.valor.solo || c.valor.solo === elegido);
  const falta = sinPrevio || (!motivo.trim() && (!c.textoSi || elegido === c.textoSi)) || (!!c.elegir && !c.elegir.multi && !elegido) || (pideValor && !valor.trim() && c.valor!.k !== "QUIÉNES SOMOS") || (!!c.valor2 && !valor2.trim()) || (!!otra && !otro);
  return (<>
    {abre ? <ConfirmarMotivo c={hojaAbrir(E2, abre.clase, abre.id)} desk={desk} onBack={() => setAbre(null)} onDone={() => { setAbre(null); setErr(null); }} /> : null}
    <div style={{ display: abre ? "none" : "flex", flexDirection: "column", gap: 12 }}>
      {c.valor?.hasta != null ? <PanelBloques bloques={[cajaDinero(E2, { k: c.valor.k, val: valor, cero: true, max: c.valor.hasta / 100, onChange: setValor, help: E2(`De $0 a ${usdC(c.valor.hasta)}.`, `From $0 to ${usdC(c.valor.hasta)}.`) })]} /> : c.valor && pideValor && !c.valor.dinero ? <PanelBloques bloques={[{ type: "field", k: c.valor.k, val: valor, onChange: (v: string) => setValor(c.valor!.fecha ? fechaTecleada(v) : v), ...(c.valor.fecha ? { im: "numeric", ph: E2("MM/DD/AAAA", "MM/DD/YYYY") } : {}), area: c.valor.area, rows: 4, max: c.valor.max, count: `${valor.length}/${c.valor.max}` }]} /> : null}
      {c.valor2 ? <PanelBloques bloques={[{ type: "field", k: c.valor2.k, val: valor2, onChange: (v: string) => setValor2(v), max: c.valor2.max, ph: c.valor2.ph }]} /> : null}
      <A.ReasonConfirm {...hojaEt(E2)} desk={desk} title={c.titulo} sub={c.sub ?? (c.nota === "persona" ? E2("El motivo lo ve la persona afectada y queda en la auditoría.", "The person affected sees the reason, and it stays in the audit log.") : c.nota === "banco" ? E2("Lo lee el banco junto con la evidencia.", "The bank reads it with the evidence.") : E2("Solo lo ve el equipo.", "Only the team sees it."))}
        placeholder={c.nota === "persona" ? E2("Escríbelo como se lo dirías a la persona.", "Write it the way you would say it to the person.") : c.nota === "banco" ? E2("Escríbelo para el banco, en inglés si puedes.", "Write it for the bank, in English if you can.") : E2("Queda en la auditoría con tu nombre.", "It stays in the audit log under your name.")}
        amount={c.valor?.dinero && pideValor ? { label: c.valor.k, value: valor, onChange: (e: { target: { value: string } }) => setValor(e.target.value.slice(0, c.valor!.max)), ...(c.valor.signo ? { im: "text" } : {}) } : undefined}
        warning={[!leer || previo?.de !== elegido ? undefined : previo.mal ? E2("No se pudo leer cuánto se devuelve. Vuelve atrás y ábrelo otra vez.", "We couldn’t read how much would be refunded. Go back and open it again.") : previo.t, c.elegir?.items.find((x) => x.k === elegido)?.dice].filter(Boolean).join(" ") || undefined}
        choices={(c.elegir ? [{ label: c.elegir.label, items: c.elegir.items.map((x) => ({ label: x.l, on: c.elegir!.multi ? (elegido ?? "").split(",").includes(x.k) : elegido === x.k, onClick: () => setElegido(c.elegir!.multi ? ((elegido ?? "").split(",").filter(Boolean).includes(x.k) ? (elegido ?? "").split(",").filter((y) => y && y !== x.k) : (elegido ?? "").split(",").filter(Boolean).concat(x.k)).join(",") : x.k) })), empty: E2("No hay a quién elegir.", "No one to choose.") }] : []).concat(otra ? [{ label: otra.label, items: otra.items.map((x) => ({ label: x.l, on: otro === x.k, onClick: () => setOtro(x.k) })), empty: "" }] : [])}
        templates={(c.plantillas ?? []).map((t) => ({ label: t, on: motivo === t, onClick: () => setMotivo(t) }))}
        reason={motivo} onReason={(e: { target: { value: string } } | string) => setMotivo(typeof e === "string" ? e : e.target.value)}
        autoFocus={!c.plantillas?.length} cta={pend ? E2("Guardando…", "Saving…") : c.cta ?? E2("Confirmar", "Confirm")} danger={c.peligro} disabled={falta || pend}
        onConfirm={() => { if (falta || pend) return; start(async () => { setErr(null); const r = await conRedAdm(() => c.hacer(motivo.trim(), elegido, valor, valor2, otra ? otro : null), E2("", "x") === "x"); if (!r.ok) { setErr(r.mensaje); const ab = (r as Extract<ResAdm, { ok: false }>).abrir; if (ab) setAbre(ab); } else onDone(r); }); }}
        onBack={() => { if (err) refrescar(alDia); onBack(); }} eyebrow={objeto ? `${hojaEt(E2).eyebrow} · ${objeto}` : hojaEt(E2).eyebrow} />
      {err ? <div role="alert" ref={verAviso}><A.AdminNote tone="bad">{err}</A.AdminNote></div> : null}
    </div>
  </>);
}

/* 23 dic · «Resolver y devolver» de unos boletos (Colas y Soporte): las opciones, sus montos y lo que dice cada una vienen del servidor (lib/boletos-devolucion-equipo). */
export function hojaDevolverBoletos(E2: EF, D: OpcionDev[], num: string, antes: string[]): Omit<Confirmar, "hacer"> {
  const t = (b: { es: string; en: string }) => E2(b.es, b.en), tope = D.find((x) => x.k === "cortesia")?.monto;
  return { titulo: E2(`Resolver y devolver · orden ${num}`, `Resolve and refund · order ${num}`), cta: E2("Resolver y devolver", "Resolve and refund"), peligro: true, nota: "persona",
    sub: E2("Vuelve a su tarjeta en 3 a 5 días hábiles. Tu respuesta la lee la persona; ella y el organizador ven quién lo paga y qué pasó con el boleto.", "It goes back to their card in 3 to 5 business days. The person reads your reply; they and the organizer see who pays it and what happened to the ticket."),
    elegir: { label: E2("QUÉ DEVOLUCIÓN ES", "WHICH REFUND THIS IS"), items: D.map((x) => ({ k: x.k, l: t(x.l), dice: t(x.dice) })), ini: D[0]?.k },
    ...(tope ? { valor: { k: E2("CUÁNTO PAGA TO'LATINO (DÓLARES)", "HOW MUCH TO'LATINO PAYS (DOLLARS)"), dinero: true, ini: "", max: 8, solo: "cortesia" } } : {}),
    plantillas: [...antes, E2("Revisamos tu compra y te devolvemos a tu tarjeta. Lo ves en 3 a 5 días hábiles.", "We reviewed your purchase and are refunding your card. You will see it in 3 to 5 business days.")] };
}

export function Toast({ t, desk }: { t: string | null; desk: boolean }): ReactNode {
  return t ? <div role="status" style={{ position: "fixed", left: "50%", bottom: desk ? 28 : 96, transform: "translateX(-50%)", zIndex: 90, maxWidth: 380, width: "calc(100% - 40px)", boxSizing: "border-box", padding: "12px 16px", borderRadius: 14, background: "var(--tl-ink)", color: "var(--tl-white)", font: "700 13px/1.4 Manrope,sans-serif", textAlign: "center" }}>{t}</div> : null;
}
export function useToast() {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => { if (!t) return; const x = setTimeout(() => setT(null), 2600); return () => clearTimeout(x); }, [t]);
  return [t, setT] as const;
}


export function Colas({ casos, hay = casos.length, pag = 1, porPagina = 50, conteo, vencidos, total, visibles, caso, puedeAprobar, apelarDias = 0, slas = {}, puedeRepartir = false, ajustes = null, esAdmin = false, cfgTxt = {}, ayudaH, papeles = null, fusiones = { L: [], hay: 0 }, garantias = null }: {
  casos: CasoLista[]; hay?: number; pag?: number; porPagina?: number; conteo: Record<string, number>; vencidos: number; total: number; visibles: Cola[]; caso: Caso | null; puedeAprobar: boolean; apelarDias?: number; slas?: Partial<Record<Cola, number>>;
  puedeRepartir?: boolean; ajustes?: AjustesColas | null; esAdmin?: boolean; cfgTxt?: Record<string, number>;
  fusiones?: { L: FusionConDinero[]; hay: number }; // 24 dic · las cuentas ya fusionadas que dejaron dinero o un reclamo atrás
  papeles?: number | null; // 9w-9b · los documentos de repartidores por revisar (null = el rol no los ve)
  garantias?: number | null; // C-11a · garantías de mesa por decidir (null = el rol no ve Transacciones, donde se deciden)
  ayudaH: number; // 9n-5 · las horas del negocio para responder una ayuda (Configuración · ayuda_negocio_h)
}) {
  const ahora = useAhora(); // 9b-1 · «hace N min»: el mismo ahora en el servidor y en la hidratación (lib/ahora.tsx)
  const { E2 } = useE2(), en = E2("", "x") === "x", P = plantE(E2), qn = (q: Cola) => (en ? COLAS[q].en : COLAS[q].es);
  const router = useRouter(), path = usePathname(), sp = useSearchParams();
  const w = useAncho(), desk = w >= 1024, lado = w >= 1200;
  const [toast, setToast] = useToast();
  const [conf, setConf] = useState<Confirmar | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  // 9n · Lote en escritorio (elegir varios → Tomar / Asignar a… / Soltar) y los atajos J/K (siguiente/anterior) · A (aprobar) · R (rechazar).
  const [sel, setSel] = useState<string[] | null>(null);
  const actsRef = useRef<{ l: string; v?: string; off?: boolean; onClick: () => void }[]>([]);
  const [pend, start] = useTransition();
  // 7g · El copiloto en una ayuda escalada (cola «sop»): el borrador va al mensaje de «Resolver con un mensaje»; nada se envía solo.
  // S-47 · Lo que un Admin abrió de un caso retenido: se baja entero y se mira aquí; al salir del caso se suelta.
  const [abierto, setAbierto] = useState<{ caso: string; src: string; tipo: "mp4" | "jpg" } | null>(null);
  useEffect(() => () => { if (abierto) URL.revokeObjectURL(abierto.src); }, [abierto]);
  const [cop, setCop] = useState<(Extract<BorradorCopiloto, { ok: true }> & { caso: string }) | null>(null), [copBusy, setCopBusy] = useState(false);
  useEffect(() => { setConf(null); setChecks({}); setCop(null); setCopBusy(false); setAbierto(null); }, [caso?.id]);
  const sugerir = (id: string) => { setCopBusy(true); copilotoSugerir({ cola: id }).then((r) => {
    setCopBusy(false);
    if (!r.ok) { setToast(r.msg); if (r.apagado) refrescar(router); return; }
    setCop({ ...r, caso: id }); setToast(E2("Revísalo antes de enviar: sale con tu nombre.", "Review it before sending: it goes out under your name."));
  }, () => { setCopBusy(false); setToast(E2("El Compa no está disponible ahora. Escribe tu respuesta.", "El Compa isn't available right now. Write your reply.")); }); };
  const ir = (p: Record<string, string | null>) => { const q = new URLSearchParams(sp.toString()); for (const [k, v] of Object.entries(p)) { if (v === null) q.delete(k); else q.set(k, v); } if (!("pag" in p)) q.delete("pag"); router.push(`${path}${q.size ? `?${q}` : ""}`, { scroll: false }); };
  const cola = (sp.get("cola") as Cola | null) ?? null, filtro = sp.get("f");
  const run = (f: () => Promise<ResAdm>, after?: (r: ResAdm) => void) => start(async () => { const r = await conRedAdm(f, en); setToast(r.mensaje ?? (r.ok ? E2("Listo. Quedó en la auditoría.", "Done. It's in the audit log.") : "")); if (r.ok) { after?.(r); refrescar(router); } });
  // 9j · Ver las fotos de Salud con motivo no cierra el caso: se queda en él para verlas.
  const quedarse = useRef(false);
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It's in the audit log.")); setConf(null); if (quedarse.current) { quedarse.current = false; refrescar(router); return; } ir({ caso: null }); refrescar(router); };

  const lista: (Bloque | null)[] = [
    { type: "head", eye: E2(`${total} CASOS · ${vencidos} VENCIDOS`, `${total} CASES · ${vencidos} OVERDUE`), t: E2("Colas", "Queues"), s: E2("Todo lo que espera una decisión de una persona. La más vieja contra su plazo va primero.", "Everything waiting for a person's decision. The oldest against its deadline goes first."),
      act: puedeAprobar ? { l: E2("Tomar siguiente", "Take next"), v: "action", icon: "check", onClick: () => run(tomarSiguiente, (r) => { if (r.ok && r.caso) ir({ caso: r.caso }); }) } : undefined, h1: desk ? 26 : 22 },
    { type: "tabs", items: [{ l: E2("Todas", "All"), n: String(total || ""), on: !cola, onClick: () => ir({ cola: null, caso: null }) }, ...visibles.filter((k) => conteo[k]).map((k) => ({ l: qn(k), n: String(conteo[k]), on: cola === k, onClick: () => ir({ cola: k, caso: null }) })),
      // 9w-9b · Colas › Repartidores: los papeles por revisar (su propia pantalla; n = los pendientes de las ciudades del rol).
      ...(papeles !== null ? [{ l: E2("Repartidores · papeles", "Drivers · documents"), n: papeles ? (papeles > 99 ? "99+" : String(papeles)) : undefined, on: false, onClick: () => router.push("/admin/colas/repartidores") }] : []),
      // C-11a · Solo cuando hay alguna: se decide en Transacciones, arriba de la lista.
      ...(garantias ? [{ l: E2("Garantías de mesa", "Table guarantees"), n: garantias > 99 ? "99+" : String(garantias), on: false, onClick: () => router.push("/admin/transacciones") }] : []),
      // C-2a · Colas › Cotizaciones y piezas: las cotizaciones de Auto y Hogar y las preguntas por una pieza, para moderar (su propia pantalla).
      { l: E2("Cotizaciones y piezas", "Quotes and parts"), on: false, onClick: () => router.push("/admin/colas/cotizaciones") },
      // E-2 · Colas › Urgencias de Auto: sin persona, vehículo ni lugar (lib/admin-urgencias.ts).
      { l: E2("Urgencias de Auto", "Auto emergencies"), on: false, onClick: () => router.push("/admin/colas/urgencias") },
      // 24 dic · Derechos de autor: alta a mano y los avisos aceptados (solo quien tiene la cola).
      ...(visibles.includes("dmca") ? [{ l: E2("Derechos de autor · avisos", "Copyright · notices"), on: false, onClick: () => router.push("/admin/colas/derechos") }] : [])] },
    { type: "chips", items: [["mios", E2("Míos", "Mine")], ["sin", E2("Sin asignar", "Unassigned")], ["venc", E2("Vencidos", "Overdue")]].map(([k, l]) => ({ l: l!, v: filtro === k ? "selected" : "filter", onClick: () => ir({ f: filtro === k ? null : k! }) })) },
    // 9al-7 · En Licencias: las de licor que vencen (su propia pantalla).
    cola === "lic" ? { type: "acts", items: [{ l: E2("Licencias de licor por vencer", "Liquor licenses expiring"), v: "secondary", icon: "calendar", onClick: () => router.push("/admin/colas/licencias-licor") }] } : null,
  ];
  const regla = cola ? COLAS[cola] : null;
  const asignarA = (ids: string[]) => start(async () => {
    const eq = await conRedAdm(() => equipoDeCola(ids[0]!), E2("", "x") === "x");
    if (!Array.isArray(eq)) { setToast(eq.mensaje); return; }
    if (!eq.length) { setToast(E2("Nadie más del equipo trabaja esa cola en esa ciudad.", "No one else on the team works that queue in that city.")); return; }
    setConf({ titulo: ids.length === 1 ? E2("Asignar el caso a…", "Assign the case to…") : E2(`Asignar ${ids.length} casos a…`, `Assign ${ids.length} cases to…`), cta: E2("Asignar", "Assign"), elegir: { label: E2("PERSONA DEL EQUIPO", "TEAM MEMBER"), items: eq.map((x) => ({ k: x.id, l: x.nombre })) },
      sub: E2("Le sale en «Míos». Si no lo decide en el tiempo de Configuración › Colas, vuelve a la cola. Queda en la auditoría.", "It shows in their “Mine”. If they don't decide within the time set in Configuration › Queues, it goes back to the queue. It stays in the audit log."), ini: E2("Reparto del día", "Today's assignments"), plantillas: [E2("Reparto del día", "Today's assignments"), E2("Sabe de este tema", "Knows this topic"), E2("Cubre a alguien de vacaciones", "Covering for someone on vacation")],
      nota: "interna", hacer: async (m, e) => { const r = await asignarCaso(ids, e, m); if (r.ok) setSel(null); return r; } });
  });
  // Atajos de teclado (escritorio): no se activan escribiendo en un campo.
  useEffect(() => {
    if (!desk) return;
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || conf || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
      const k = e.key.toLowerCase(), i = casos.findIndex((x) => x.id === caso?.id);
      if (k === "j" || k === "k") {
        const n = casos[k === "j" ? Math.min(casos.length - 1, i + 1) : Math.max(0, i < 0 ? 0 : i - 1)];
        if (n && n.queue !== "ticket") { e.preventDefault(); ir({ caso: n.id }); }
      } else if ((k === "a" || k === "r") && caso) {
        const a = actsRef.current.filter((x) => !x.off), b = k === "a" ? a.find((x) => x.v !== "danger") : a.find((x) => x.v === "danger");
        if (b) { e.preventDefault(); b.onClick(); }
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [desk, casos, caso?.id, conf]); // eslint-disable-line react-hooks/exhaustive-deps
  const ancho = desk && !(lado && caso);
  const tarjetas = casos.map((x) => (
    <A.QueueCard key={x.id} icon={COLAS[x.queue].icon} state={x.esp.state} {...(x.plan ? filaPlan(x.plan, x.plan.negocio, E2) : { title: en ? x.en.title : x.title, sub: en ? x.en.sub : x.sub })} meta={qn(x.queue)}
      priority={x.priority === "alta" ? E2("ALTA", "HIGH") : undefined} who={x.who && en && x.who.en ? { ...x.who, name: x.who.en } : x.who} sla={en ? x.esp.label.replace("VENCIDO", "OVERDUE") : x.esp.label} assignee={x.assignee ? { name: x.assignee } : undefined}
      wide={ancho} columns={ancho ? "40px minmax(0,1.6fr) minmax(0,1fr) auto" : "40px minmax(0,1fr) auto"} active={sel ? sel.includes(x.id) : caso?.id === x.id}
      onClick={() => (sel ? (x.queue === "ticket" ? setToast(E2("Un caso de Soporte se trabaja en Soporte.", "A Support case is handled in Support.")) : setSel(sel.includes(x.id) ? sel.filter((y) => y !== x.id) : [...sel, x.id])) : x.queue === "ticket" && x.tk ? router.push(`/admin/soporte?caso=${x.tk}`) : ir({ caso: x.id }))} />));

  const detalle = caso ? cuerpo() : null;
  function cuerpo(): ReactNode {
    const k = caso!, Q = COLAS[k.queue], n = k.negocio, out: (Bloque | null)[] = [];
    const esEntrega = k.queue === "entrega";
    const nn = n?.name ?? "", AYD = AYUDA_DE_L(E2);
    const titulo = k.reservado ? E2("Caso reservado", "Private case") : (esEntrega ? `${E2("Incidencia de entrega", "Delivery incident")}${n?.name ? ` · ${n.name}` : ""}` : null) ?? tituloComunidad(k, E2) ?? tituloEventos(k, E2) ?? tituloDrive(k, E2) ?? tituloReportes(k, E2) ?? tituloDerechos(k, E2) ?? tituloVelorio(k, E2) ?? tituloPlan(k, E2) ?? tituloAlcohol(k, E2) ?? tituloParada(k, E2) ?? ("cambioNeg" in k && k.cambioNeg ? `${CAMBIO_NEG(E2)[k.cambioNeg.type] ?? E2("Cambio sensible", "Sensitive change")} · ${k.cambioNeg.nombre}` : null) ?? (k.queue === "cambio" && "cambio" in k && k.cambio ? `${k.cambio.type === "deleteUser" ? E2("Borrar cuenta", "Delete account") : k.cambio.type === "mergeUser" ? E2("Fusionar cuentas", "Merge accounts") : E2("Cambio sensible", "Sensitive change")} · ${k.cambio.nombre ?? k.cambio.phone}` : k.queue === "cambio" ? `${E2("Reclamo", "Claim")} · ${nn}` : k.queue === "lic" ? `${E2("Licencia", "License")} · ${nn}` : k.queue === "sello" ? `${E2("Sello", "Seal")} · ${nn}` : k.queue === "nuevo" ? n?.name ?? "" : k.queue === "medios" ? `${E2("Foto marcada", "Flagged photo")} · ${nn}` : k.queue === "cuidado" ? `${E2("Cuidado de niños", "Child care")} · ${nn}` : k.queue === "salir" ? `${E2("No le dejan cancelar", "Won't let them cancel")} · ${nn}` : k.queue === "grupo" ? `${E2("Grupos que no abrieron", "Groups that didn't open")} · ${nn}` : k.queue === "plantones" ? `${E2("Plantones", "No-shows")} · ${nn}` : k.queue === "vivienda" ? `${k.subject_kind === "listing" ? E2("Vivienda para mayores", "Senior housing") : E2("Vivienda justa", "Fair housing")} · ${nn}` : k.queue === "mano" ? `${E2("Escrito a mano", "Typed by the business")} · ${nn}` : k.queue === "estafa" ? `${E2("Posible estafa", "Possible scam")} · ${nn}` : k.queue === "ticket" ? `${E2("Soporte", "Support")} · ${"tk" in k && k.tk ? k.tk : E2("caso", "case")}` : k.queue === "sop" ? `${AYD["ayuda" in k && k.ayuda ? k.ayuda.k : "order"] ?? E2("Ayuda con un pedido", "Help with an order")} · ${nn}` : k.queue === "mesa" ? `${E2("Mesas no respetadas", "Tables not honored")} · ${nn}` : k.queue === "noid" ? `${E2("Sin identificación", "No ID")} · ${nn}` : k.queue === "rep" ? `${E2("Reseña reportada", "Reported review")} · ${nn}` : k.queue === "rec" && "rec" in k ? k.rec?.business_name ?? "" : "");
    out.push({ type: "head", eye: `${en ? Q.en.toUpperCase() : Q.es.toUpperCase()} · ${k.esp.r >= 1 ? E2(`${k.esp.t} · VENCIDO`, `${k.esp.t} · OVERDUE`) : E2(`${k.esp.t} esperando`, `${k.esp.t} waiting`)}`, t: titulo, h1: 22, onBack: lado ? undefined : () => ir({ caso: null }) });
    if (k.status !== "open") return <><PanelBloques bloques={[out[0]!, { type: "empty", icon: "check", t: E2("Ya se decidió", "Already decided"), s: E2("Este caso salió de la cola.", "This case has left the queue.") }]} /></>;
    // 7b · Un caso de Soporte se trabaja en su ficha de Soporte (hilo, macros, notas internas, devolver).
    if (k.queue === "ticket") return <PanelBloques bloques={[out[0]!, { type: "note", tone: "info", icon: "chat", t: E2("Este caso se contesta en Super Admin › Soporte: ahí están el hilo, las macros, las notas internas y «Resolver y devolver».", "This case is answered in Super Admin › Support: the thread, macros, internal notes and “Resolve and refund” are there."), cta: E2("Abrir en Soporte", "Open in Support"), onCta: () => router.push("tk" in k && k.tk ? `/admin/soporte?caso=${k.tk}` : "/admin/soporte") }]} />;
    const notas: ReactNode[] = [];
    // 30 nov (0260) · Lo suyo (su persona o un negocio suyo) no se toma: sin «Tomar» ni «Tomarlo» (tomarCaso lo exige) y lo dice. Guardián equipoNoActuaSobreSuNegocio.
    const suyo = k.suyoP || k.suyoN || k.desconocido;
    // (Revisión de Fable, M10) Si su persona no la dice ya otra nota de lo suyo (la apelación, el reporte de usuario, el cambio, el reclamo, la ayuda, la
    // disputa o la renta: 0258), lo dice esta.
    const kk = k as { suya?: boolean; apel?: { mia?: boolean; suya?: boolean } | null; cambio?: { suya?: boolean } | null; cambioNeg?: { suya?: boolean } | null; reclamo?: { suya?: boolean } | null; revision?: { mia?: boolean } | null };
    const yaDice = !!(kk.suya || kk.revision?.mia || kk.apel?.mia || kk.apel?.suya || kk.cambio?.suya || kk.cambioNeg?.suya || kk.reclamo?.suya);
    if (k.suyoN) notas.push(<A.AdminNote key="sn" tone="warn" icon="lock">{E2("Este caso es de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo decide otra persona del equipo. No lo tomas; asígnalo a otra persona si repartes.", "This case is about a business of yours (you’re its owner or on its team, or an account merged with yours is): another team member decides it. You don’t take it; assign it to someone else if you hand out cases.")}</A.AdminNote>);
    else if (k.suyoP && ["rep", "medios", "chat", "rec"].includes(k.queue)) notas.push(<A.AdminNote key="sp" tone="warn" icon="lock">{E2("Es tuyo (lo escribió o lo subió tu cuenta, o una que se juntó con la tuya, o es una conversación tuya): lo decide otra persona del equipo. No lo tomas.", "It’s yours (your account, or one merged with yours, wrote or uploaded it, or it’s your conversation): another team member decides it. You don’t take it.")}</A.AdminNote>);
    else if (k.suyoP && !yaDice) notas.push(<A.AdminNote key="sq" tone="warn" icon="lock">{E2("Este caso es sobre tu persona (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo. No lo tomas.", "This case is about you (your account or one merged with yours): another team member decides it. You don’t take it.")}</A.AdminNote>);
    else if (k.desconocido) notas.push(<A.AdminNote key="sd" tone="warn" icon="lock">{E2("Este tipo de caso todavía no dice de quién es: nadie lo decide desde aquí hasta que lo tenga. Avisa al equipo técnico.", "This kind of case doesn’t say yet whose it is: no one decides it from here until it does. Tell the tech team.")}</A.AdminNote>);
    // (Revisión de Fable, M9) Lo suyo que ya tenía asignado no queda atrapado: lo suelta, aunque no reparta.
    if (k.mine && suyo && k.puedeDecidir) notas.push(<A.AdminNote key="ss" tone="info" icon="users" cta={E2("Soltar", "Release")} onCta={() => run(() => asignarCaso([k.id], null))}>{E2("Lo tienes asignado, pero no lo decides tú: suéltalo para que lo tome otra persona del equipo.", "It’s assigned to you, but you don’t decide it: release it so another team member takes it.")}</A.AdminNote>);
    if (k.assigned_to && !k.mine) notas.push(<A.AdminNote key="a" tone="warn" icon="users" cta={k.puedeDecidir && !suyo ? E2("Tomarlo", "Take it") : undefined} onCta={() => run(() => tomarCaso(k.id))}>{E2(`Lo está viendo ${k.assignee ?? "otra persona"}.`, `${k.assignee ?? "Someone else"} is looking at it.`)}</A.AdminNote>);
    else if (!k.assigned_to && k.puedeDecidir && !suyo) notas.push(<A.AdminNote key="a" tone="info" icon="users" cta={E2("Tomar", "Take")} onCta={() => run(() => tomarCaso(k.id))}>{E2("Sin asignar. Tómalo para que nadie más lo trabaje.", "Unassigned. Take it so no one else works on it.")}</A.AdminNote>);
    if (!k.puedeDecidir) notas.push(<A.AdminNote key="p" tone="warn" icon="lock">{E2("Tu rol solo puede ver esta cola.", "Your role can only view this queue.")}</A.AdminNote>);
    const verSalud = (hid: string): NonNullable<typeof conf> => ({ titulo: E2("Ver una ayuda de Salud", "View a Health request"), cta: E2("Ver", "View"), sub: E2("El motivo queda en la auditoría con tu nombre. Se abre solo para ti durante 10 minutos.", "The reason stays in the audit log with your name. It opens only for you for 10 minutes."),
      plantillas: [E2("Revisar la factura para decidir la ayuda.", "Review the bill to decide the help request."), E2("El paciente pidió que revisemos su cobro.", "The patient asked us to review their charge.")], nota: "interna", hacer: async (m) => { const r = await verFotosSalud(hid, m); quedarse.current = r.ok; return r; } });
    // Seguridad · S-99 · Reservado: nada más llegó del servidor. Se abre con la misma hoja de motivo.
    if (k.reservado && conf) return <><ConfirmarMotivo objeto={titulo} c={conf} desk={false} onBack={() => setConf(null)} onDone={hecho} /></>;
    if (k.reservado) { const rs = k.reservado; return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}><PanelBloques bloques={[out[0]!]} />{notas}<PanelBloques bloques={[
      { type: "note", tone: "warn", icon: "lock", t: NOTA_RESERVADO(E2) }, { type: "acts", items: [{ l: E2("Ver con motivo", "View with a reason"), v: "secondary", icon: "lock", off: false, onClick: () => setConf(hojaAbrir(E2, rs.clase, rs.id, (ok) => { quedarse.current = ok; })) }] }]} /></div>; }
    if (k.abierto) { const ab = k.abierto; notas.push(<A.AdminNote key="rv" tone="info" icon="lock" cta={RENOVAR(E2)} onCta={() => setConf(hojaAbrir(E2, ab.clase, ab.id, (ok) => { quedarse.current = ok; }))}>{NOTA_ABIERTO(E2)}</A.AdminNote>); }
    const filaNeg = n ? <A.AdminList key="n" rows={[{ image: n.cover ?? undefined, initials: n.cover ? undefined : n.name.slice(0, 1), title: n.name, sub: `${n.cat} · ${n.plan === "pro" ? "Pro" : "Free"}${n.verified ? E2(" · Verificado", " · Verified") : ""}`, chevron: true, onClick: () => router.push(`/admin/negocios/${n.id}`) }]} /> : null;
    const cuerpoB: (Bloque | null)[] = [];
    let acts: { l: string; v?: string; icon?: string; off?: boolean; onClick: () => void }[] = [];
    let extra: ReactNode = null;
    // 7g · El copiloto (solo la cola «sop» y solo si el servidor dice que está): la nota con el resumen y el siguiente paso, el borrador, y el botón.
    const copOn = k.queue === "sop" && "copiloto" in k && !!k.copiloto, cp = copOn && cop && cop.caso === k.id ? cop : null;
    const copBloques: Bloque[] = cp ? [
      { type: "note", tone: "info", icon: "help", t: `EL COMPA · ${cp.resumen}${cp.siguiente ? E2(` Siguiente paso: ${cp.siguiente}`, ` Next step: ${cp.siguiente}`) : ""}${cp.devolver ? E2(" Si corresponde devolver, «Resolver y devolver» lo decides tú.", " If a refund applies, you decide with “Resolve and refund”.") : ""}${cp.ai ? "" : E2(" (sin IA: borrador de reglas)", " (no AI: rules-based draft)")}`,
        ...(cp.fuente ? { cta: E2(`Ayuda: ${cp.fuente.titulo.es}`, `Help: ${cp.fuente.titulo.en}`), onCta: () => window.open(cp.fuente!.href, "_blank", "noopener") } : {}) },
      { type: "note", tone: "ink", icon: "quote", t: E2(`BORRADOR DE EL COMPA · «${cp.borrador}» · Revísalo antes de enviar: sale con tu nombre.`, `EL COMPA DRAFT · “${cp.borrador}” · Review it before sending: it goes out under your name.`) }] : [];
    const copAct = copOn ? [{ l: copBusy ? E2("El Compa está escribiendo…", "El Compa is writing…") : cp ? E2("Otro borrador con El Compa", "Another draft with El Compa") : E2("Sugerir respuesta con El Compa", "Suggest a reply with El Compa"), v: "secondary", icon: "help", off: copBusy, onClick: () => sugerir(k.id) }] : [];
    if (k.queue === "sello" && n) {
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("DIRECCIÓN", "ADDRESS"), v: n.address ?? "—" }, { k: E2("TELÉFONO", "PHONE"), v: n.phone || "—" }, { k: E2(`EN ${n.ciudad.toUpperCase()} DESDE`, `IN ${n.ciudad.toUpperCase()} SINCE`), v: n.founded ? String(n.founded) : "—" }, { k: E2("FOTOS", "PHOTOS"), v: String(n.fotos) }, { k: E2("RESEÑAS", "REVIEWS"), v: String(n.reviews) }, { k: "PLAN", v: n.plan === "pro" ? "Pro" : "Free" }] });
      cuerpoB.push({ type: "group", k: E2("LISTA DE VERIFICACIÓN", "VERIFICATION CHECKLIST") });
      extra = (
        <A.AdminList rows={([["existe", E2(`Existe en ${n.ciudad} (dirección y fotos coinciden)`, `Exists in ${n.ciudad} (address and photos match)`)], ["representa", E2("Quien pide representa al negocio (teléfono del local)", "The requester represents the business (location phone)")], ["coincide", E2("La página dice lo que el negocio hace", "The page says what the business does")]] as const).map(([key, t]) => ({
          icon: checks[key] ? "check" : "help", title: t, toggle: !!checks[key], onClick: () => setChecks((z) => ({ ...z, [key]: !z[key] })), bg: checks[key] ? "var(--tl-ds-e3f4f1)" : undefined }))} />);
      const tres = !!(checks.existe && checks.representa && checks.coincide);
      acts = [
        { l: E2("Aprobar sello", "Approve seal"), v: "action", icon: "verified", onClick: () => (tres ? run(() => decidirSello(k.id, "aprobar", "", checks), () => ir({ caso: null })) : setToast(E2("Marca las tres comprobaciones primero.", "Check all three items first."))) },
        { l: E2("Pedir un dato", "Ask for info"), v: "ghost", icon: "chat", onClick: () => setConf({ titulo: E2("¿Qué le falta?", "What's missing?"), plantillas: P.selloInfo, nota: "persona", hacer: (m) => decidirSello(k.id, "info", m, checks) }) },
        { l: E2("No aprobar", "Don't approve"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2("¿Por qué no se aprueba?", "Why isn't it approved?"), plantillas: P.selloNo, peligro: true, nota: "persona", hacer: (m) => decidirSello(k.id, "no", m, checks) }) },
      ];
    }
    if (k.queue === "nuevo" && n) {
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("CATEGORÍA", "CATEGORY"), v: n.cat }, { k: E2("SUBCATEGORÍAS", "SUBCATEGORIES"), v: n.subs ?? "—" }, { k: E2("FOTOS", "PHOTOS"), v: String(n.fotos) }, { k: E2("ORIGEN", "SOURCE"), v: E2("Publica tu negocio", "List your business") }, { k: "PLAN", v: n.plan === "pro" ? (n.trial ? E2("Pro · prueba 30 días", "Pro · 30-day trial") : "Pro") : "Free" }] });
      cuerpoB.push({ type: "note", tone: "info", t: E2("Revisión ligera: nombre real, categoría correcta, fotos del negocio. Nada más.", "Light review: real name, correct category, photos of the business. Nothing else.") });
      acts = [
        { l: E2("Ver como cliente", "View as customer"), icon: "search", onClick: () => window.open(`/n/${n.id}`, "_blank") },
        { l: E2("Todo bien", "All good"), v: "action", icon: "check", onClick: () => run(() => decidirNuevo(k.id, "ok", ""), () => ir({ caso: null })) },
        { l: E2("Ocultar", "Hide"), v: "danger", icon: "ban", onClick: () => setConf({ titulo: E2("¿Por qué se oculta?", "Why is it hidden?"), plantillas: P.biz, peligro: true, elegir: elegirCausa(E2), previo: previoNegocio(n.id, E2), nota: "persona", hacer: (m, x) => decidirNuevo(k.id, "ocultar", m, x) }) },
      ];
    }
    if (k.queue === "cambio" && "reclamo" in k && k.reclamo && n) {
      const c = k.reclamo, ROL: Record<string, string> = { dueno: E2("dueño", "owner"), socio: E2("socio", "partner"), encargado: E2("encargado", "manager") }, DOC: Record<string, string> = { licencia: E2("Licencia del negocio", "Business license"), servicio: E2("Factura de luz o agua", "Electric or water bill"), ein: E2("Carta del IRS con el EIN", "IRS letter with the EIN"), otro: E2("Otro documento", "Other document") };
      const diasAviso = c.notified ? Math.floor((ahora - new Date(c.notified).getTime()) / 86_400_000) : null;
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("LO RECLAMA", "CLAIMED BY"), v: `${c.quien ?? E2("Sin nombre", "No name")} · ${c.quien_tel}` }, { k: E2("AFECTA A", "AFFECTS"), v: E2("El panel del negocio pasa a esta persona", "The business dashboard goes to this person") }, { k: E2("RECLAMO", "CLAIM"), v: `#${c.id}` }, { k: E2("ORIGEN", "SOURCE"), v: c.source === "publica" ? E2("Publica tu negocio (nombre repetido)", "List your business (duplicate name)") : E2("Recuperar tu negocio", "Recover your business") }] });
      if (c.doc) extra = <div style={{ height: 220, borderRadius: 18, backgroundImage: fotoFondo(`/api/admin/reclamo/${c.id}`, 540), backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center", backgroundColor: "var(--tl-photo-bg)" }} />;
      cuerpoB.push({ type: "group", k: E2("EVIDENCIAS", "EVIDENCE") });
      cuerpoB.push({ type: "rows", items: [
        c.method === "call_code" ? { icon: "check", ibg: "rgba(0,229,196,.14)", ifg: "var(--tl-open-text)", t: E2("Código por mensaje al teléfono del negocio: correcto", "Code by text to the business phone: correct") } : { icon: "check", ibg: "rgba(0,229,196,.14)", ifg: "var(--tl-open-text)", t: E2(`Documento: ${DOC[c.doc_kind ?? "otro"]} (foto abajo)`, `Document: ${DOC[c.doc_kind ?? "otro"]} (photo below)`) },
        { icon: "users", t: E2(`Dice que es ${ROL[c.role] ?? c.role} del negocio`, `Says they're the business ${ROL[c.role] ?? c.role}`) },
        ...(c.dueno_actual ? [{ icon: "warning", ibg: "rgba(255,176,32,.14)", ifg: "var(--tl-pro-ink)", t: E2(`Ya tiene dueño: ${c.dueno_actual}.`, `Already has an owner: ${c.dueno_actual}.`), s: diasAviso == null ? E2("Sin aviso.", "Not notified.") : diasAviso >= 7 ? E2(`Vio el aviso hace ${diasAviso} días: ya puede aplicarlo un Admin.`, `Saw the notice ${diasAviso} days ago: an Admin can apply it now.`) : E2(`Vio el aviso hace ${diasAviso} ${diasAviso === 1 ? "día" : "días"}: tiene 7 días para responder.`, `Saw the notice ${diasAviso} ${diasAviso === 1 ? "day" : "days"} ago: they have 7 days to respond.`) }] : []),
      ] });
      cuerpoB.push({ type: "note", tone: "ink", icon: "quote", t: E2(`LO QUE PIDIÓ · «${c.note ?? (c.source === "publica" ? "Pidió recuperar el negocio desde Publica tu negocio (nombre repetido)." : "Pidió recuperar el negocio.")}»`, `WHAT THEY ASKED · “${c.note ?? (c.source === "publica" ? "Asked to recover the business from List your business (duplicate name)." : "Asked to recover the business.")}”`) });
      // 30 nov (0258 · revisión de Fable, I1) · Su propio reclamo o el de un negocio suyo: sin botones; decidirReclamo lo vuelve a exigir.
      if (c.suya) cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Este reclamo es tuyo, o el negocio es tuyo (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.", "This claim is yours, or the business is yours (your account or one merged with yours): another team member decides it.") });
      acts = c.suya ? [] : [
        { l: E2("Aplicar cambio", "Apply change"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2("Confirmar el cambio", "Confirm the change"), sub: E2("Quien reclama pasa a ser el dueño y entra al panel. El motivo queda en la auditoría.", "The claimant becomes the owner and gets into the dashboard. The reason stays in the audit log."), cta: E2("Aplicar", "Apply"), nota: "interna", hacer: (m) => decidirReclamo(k.id, true, m) }) },
        { l: E2("Rechazar", "Reject"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2("¿Por qué no se aplica?", "Why isn't it applied?"), sub: E2("El motivo lo ve quien reclamó.", "The claimant sees the reason."), peligro: true, plantillas: [E2("El documento no muestra el nombre del negocio", "The document doesn't show the business name"), E2("La dirección no coincide con la página", "The address doesn't match the page"), E2("No pudimos confirmar que eres del negocio", "We couldn't confirm you're with the business")], nota: "persona", hacer: (m) => decidirReclamo(k.id, false, m) }) },
      ];
    }
    if (k.queue === "cambio" && "cambio" in k && k.cambio) {
      const c = k.cambio;
      extra = c.fusion ? <CuentasFusion f={c.fusion} en={en} abrir={(h) => router.push(h)} /> : <A.AdminList rows={[{ initials: (c.nombre ?? "?").slice(0, 1), title: c.nombre ?? E2("(sin nombre todavía)", "(no name yet)"), sub: `${c.phone}${c.ciudad ? ` · ${c.ciudad}` : ""}`, chevron: true, onClick: () => router.push(`/admin/usuarios/${c.target_id}`) }]} />;
      const fusion = c.type === "mergeUser";
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("LO PIDIÓ", "REQUESTED BY"), v: c.quien ?? E2("Equipo", "Team") }, { k: E2("AFECTA A", "AFFECTS"), v: fusion ? E2(`Esta cuenta pasa a la de ${c.hacia ?? "la otra cuenta"}`, `This account moves into ${c.hacia ?? "the other account"}`) : E2("La cuenta y todo lo suyo", "The account and everything in it") }, { k: E2("PEDIDO", "REQUEST"), v: `#${c.id}` }, { k: E2("NEGOCIOS DE LOS QUE ES DUEÑA", "BUSINESSES IT OWNS"), v: String(c.negocios) }] });
      cuerpoB.push({ type: "note", tone: "ink", icon: "quote", t: E2(`MOTIVO · «${c.reason}»`, `REASON · “${c.reason}”`) });
      // 9d · D5: lo que pasa a los 30 días es lo que hace la purga por el mapa de datos (Usuarios 360° › Privacidad muestra cada tabla).
      cuerpoB.push({ type: "note", tone: "info", t: fusion
        ? E2("Al aplicarlo, lo que dice «Se mueve» pasa a la cuenta que queda; la otra ya no entra. No se deshace. Queda en la auditoría.", "When applied, what “Moves” lists goes to the account that stays; the other one can no longer sign in. It can’t be undone. It stays in the audit log.")
        : E2("Al aplicarlo hay 30 días de gracia para restaurarla. Después se borra todo lo suyo; sus pedidos y cobros quedan como «Cuenta borrada», sin nombre ni teléfono (lo pide la ley), y los pagos con tarjeta quedan en Stripe.", "When applied, there's a 30-day grace period to restore it. After that everything in it is deleted; its orders and charges stay as “Deleted account”, with no name or phone (required by law), and card payments stay in Stripe.") });
      if (c.fusion?.resumen) cuerpoB.push(...resumenFusionB(c.fusion.resumen, en));
      if (c.mio) cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Lo pediste tú: lo aplica otra persona del equipo.", "You requested it: another team member applies it.") });
      // 30 nov (0258 · revisión de Fable, I1) · Un cambio sobre su propia persona: sin botones; decidirCambio lo vuelve a exigir.
      else if (c.suya) cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Este cambio es sobre tu persona (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.", "This change is about you (your account or one merged with yours): another team member decides it.") });
      acts = c.mio || c.suya ? [] : [
        { l: E2("Aplicar cambio", "Apply change"), v: "action", icon: "check", onClick: () => setConf(fusion ? { titulo: E2("Confirmar la fusión", "Confirm the merge"), sub: E2("Todo lo que se mueve pasa a la otra cuenta y esta ya no entra. Queda en la auditoría.", "Everything that moves goes to the other account and this one can no longer sign in. It stays in the audit log."), cta: E2("Aplicar", "Apply"), peligro: true, nota: "interna", hacer: (m) => decidirCambio(k.id, true, m) }
          : { titulo: E2("Confirmar el borrado", "Confirm the deletion"), sub: E2("La cuenta no puede entrar desde ahora y tiene 30 días de gracia. Queda en la auditoría.", "The account can't sign in from now on and has a 30-day grace period. It stays in the audit log."), cta: E2("Aplicar", "Apply"), peligro: true, nota: "interna", hacer: (m) => decidirCambio(k.id, true, m) }) },
        { l: E2("Rechazar", "Reject"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2("¿Por qué no se aplica?", "Why isn't it applied?"), nota: "interna", hacer: (m) => decidirCambio(k.id, false, m) }) },
      ];
    }
    // 9n-8 · El cambio de un NEGOCIO (lo pidió alguien desde el 360° o desde «Posibles duplicados»): lo aplica otra persona.
    if (k.queue === "cambio" && "cambioNeg" in k && k.cambioNeg) {
      const c = k.cambioNeg, T = c.type;
      // CTA-2 · El traspaso que pidió el dueño: las dos confirmaciones, desde cuándo se aplica, la cuenta de cobro y, si su cuenta se borra, qué día.
      const tr = c.traspaso, fTr = (iso: string) => horaAdmin(iso, en);
      // Las cuentas de las dos personas hoy: con la de quien lo da suspendida o bloqueada, o la de quien recibe sin estar activa, el servidor no lo aplica.
      const CTA: Record<string, string> = { active: E2("Activa", "Active"), muted: E2("Silenciada", "Muted"), suspended: E2("Suspendida", "Suspended"), banned: E2("Bloqueada", "Banned"), deleted_pending: E2("Se está borrando", "Being deleted"), deleted: E2("Borrada", "Deleted"), merged: E2("Unida a otra", "Merged into another") };
      const ctaMal = !!tr && (["suspended", "banned", "deleted", "merged"].includes(tr.cuentaDe) || tr.cuentaA !== "active");
      const ctaKv = (st: string | null, mal: boolean) => ({ v: st ? CTA[st] ?? st : "—", fg: mal ? "var(--tl-danger)" : undefined });
      extra = <A.AdminList rows={[
        { icon: "store", title: c.nombre, sub: T === "mergeBiz" ? `${E2("Queda", "Stays")}${c.ciudad ? ` · ${c.ciudad}` : ""}` : c.ciudad ?? "", chevron: true, onClick: () => router.push(`/admin/negocios/${c.target_id}`) },
        ...(T === "mergeBiz" && c.dup_id ? [{ icon: "store", title: c.dup ?? c.dup_id, sub: E2("Se cierra y su página lleva al que queda", "It closes and its page leads to the one that stays"), chevron: true, onClick: () => router.push(`/admin/negocios/${c.dup_id}`) }] : []),
        ...(T === "transferOwner" && c.nuevo_id ? [{ initials: (c.nuevo ?? "?").slice(0, 1), title: c.nuevo ?? E2("Sin nombre", "No name"), sub: `${E2("Nuevo dueño", "New owner")} · ${c.nuevo_tel ?? ""}`, chevron: true, onClick: () => router.push(`/admin/usuarios/${c.nuevo_id}`) }] : []),
      ]} />;
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("LO PIDIÓ", "REQUESTED BY"), v: tr ? E2(`El dueño, con su código por SMS · ${fTr(tr.pedido)}`, `The owner, with their text code · ${fTr(tr.pedido)}`) : c.quien ?? E2("Equipo", "Team") }, ...(tr?.acepto ? [{ k: E2("LO ACEPTÓ", "ACCEPTED BY"), v: E2(`Quien lo recibe, con su cuenta · ${fTr(tr.acepto)}`, `The person receiving it, with their account · ${fTr(tr.acepto)}`) }] : []), { k: E2("PEDIDO", "REQUEST"), v: `#${c.id}` },
        ...(tr ? [{ k: E2("SE PUEDE APLICAR", "CAN BE APPLIED"), v: tr.ya ? E2("Ya", "Now") : tr.desde ? E2(`Desde el ${fTr(tr.desde)}`, `From ${fTr(tr.desde)}`) : E2("Todavía no", "Not yet"), fg: tr.ya ? "var(--tl-open-text)" : "var(--tl-pro-ink)" },
          { k: E2("CUENTA DE COBRO", "PAYOUT ACCOUNT"), v: tr.cobro ? `${tr.cobro.cuenta}${tr.cobro.banco ? ` · ${E2("banco", "bank")} ·· ${tr.cobro.banco}` : ""}${tr.cobro.simulada ? E2(" · simulada", " · simulated") : ""}` : E2("No tiene", "None") },
          { k: E2("CUENTA DEL DUEÑO HOY", "CURRENT OWNER’S ACCOUNT"), ...ctaKv(tr.cuentaDe, ["suspended", "banned", "deleted", "merged"].includes(tr.cuentaDe)) }, { k: E2("CUENTA DEL NUEVO DUEÑO", "NEW OWNER’S ACCOUNT"), ...ctaKv(tr.cuentaA, tr.cuentaA !== "active") }] : []),
        ...(T === "mergeBiz" ? [{ k: E2("SE CIERRA", "CLOSES"), v: c.dup ?? "—" }, { k: E2("AFECTA A", "AFFECTS"), v: E2("Reseñas, seguidores y guardados del duplicado pasan a este; el duplicado se cierra", "The duplicate's reviews, followers and saves move to this one; the duplicate closes") }]
          : T === "changeCategory" ? [{ k: E2("DE", "FROM"), v: c.de ?? "—" }, { k: E2("A", "TO"), v: c.a ?? "—" }]
          : [{ k: E2("DUEÑO HOY", "CURRENT OWNER"), v: c.dueno ?? E2("Sin dueño", "No owner") }, { k: E2("NUEVO DUEÑO", "NEW OWNER"), v: c.nuevo ?? E2("Sin nombre", "No name") }])] });
      if (tr?.sinAviso) cuerpoB.push({ type: "note", tone: "warn", icon: "bell", t: E2("No pudimos avisar al dueño en su teléfono. Las 72 horas empiezan cuando le llegue el aviso; lo intentamos otra vez cada día.", "We could not notify the owner on their phone. The 72 hours start once the notice reaches them; we try again every day.") });
      if (ctaMal) cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Con una de las dos cuentas así, no se puede aplicar.", "With one of the two accounts like this, it can’t be applied.") });
      if (tr?.seBorra) cuerpoB.push({ type: "note", tone: "danger", icon: "clock", t: E2(`La cuenta del dueño se borra el ${fTr(tr.seBorra)}. Decide antes: ese día el traspaso se cierra sin aplicarse.`, `The owner’s account is deleted on ${fTr(tr.seBorra)}. Decide before then: that day the handover closes without being applied.`) });
      // El motivo de un traspaso es fijo y ya se lee en «Lo pidió» y «Lo aceptó».
      if (!tr) cuerpoB.push({ type: "note", tone: "ink", icon: "quote", t: E2(`MOTIVO · «${c.reason}»`, `REASON · “${c.reason}”`) });
      cuerpoB.push({ type: "note", tone: "info", t: T === "mergeBiz"
        ? E2("Al aplicarlo, el duplicado sale de búsquedas y su página lleva al que queda. Sus pedidos y cobros se quedan con él (su liquidación es de su cuenta de cobro). Si tiene pedidos o citas abiertas, o paga Pro, no se puede todavía.", "When applied, the duplicate leaves search and its page leads to the one that stays. Its orders and charges stay with it (its payout belongs to its payout account). If it has open orders or appointments, or pays for Pro, it can't be done yet.")
        : T === "changeCategory" ? E2("Al aplicarlo cambian sus módulos en la página, sus filtros y «lo que importa» en reseñas. Las subcategorías las elige el dueño otra vez; le llega un aviso.", "When applied, its page modules, filters and “what matters” in reviews change. The owner picks subcategories again; they get a notice.")
        : tr ? `${E2("Al aplicarlo, el nuevo dueño entra al panel con todo el acceso, el anterior sale y su tarjeta deja de pagar.", "When applied, the new owner gets full dashboard access, the previous one is removed and their card stops paying.")}${tr.cobro ? ` ${E2("La cuenta de cobro no cambia (en Stripe se ve a nombre de quién está): los envíos al banco del negocio quedan en pausa hasta que el nuevo dueño la confirme.", "The payout account does not change (Stripe shows whose name it is under): the business’s bank payouts stay on hold until the new owner confirms it.")}` : ""}`
        : E2("Al aplicarlo, el nuevo dueño entra al panel con todo el acceso y el anterior sale; los dos reciben su aviso. La cuenta de cobro es del negocio y no cambia.", "When applied, the new owner gets full dashboard access and the previous one is removed; both are notified. The payout account belongs to the business and doesn't change.") });
      if (c.mio) cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Lo pediste tú: lo aplica otra persona del equipo.", "You requested it: another team member applies it.") });
      // 30 nov (0258 · revisión de Fable, I1) · Un cambio sobre su propia persona: sin botones; decidirCambio lo vuelve a exigir.
      else if (c.suya) cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Este cambio es sobre tu persona (tu cuenta o una que se juntó con la tuya): lo decide otra persona del equipo.", "This change is about you (your account or one merged with yours): another team member decides it.") });
      acts = c.mio || c.suya ? [] : [
        { l: E2("Aplicar cambio", "Apply change"), v: "action", icon: "check", off: !!tr && (!tr.ya || ctaMal), onClick: () => setConf({ titulo: E2("Confirmar el cambio", "Confirm the change"), sub: E2("Queda en la auditoría con tu motivo.", "It stays in the audit log with your reason."), cta: E2("Aplicar", "Apply"), peligro: T !== "changeCategory", previo: T === "changeCategory" && n ? previoVivas(n.id, E2, "categoria") : undefined, nota: "interna", hacer: (m) => decidirCambio(k.id, true, m) }) },
        { l: E2("Rechazar", "Reject"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2("¿Por qué no se aplica?", "Why isn't it applied?"),
          // Un traspaso lo leen dos personas: ven el motivo elegido de la lista fija (lib/traspaso-motivos.ts), nunca lo que escribe el equipo.
          ...(tr ? { sub: E2("Quien lo da y quien lo recibe ven el motivo que elijas. Lo que escribas abajo solo lo ve el equipo.", "The current owner and the person receiving it see the reason you pick. Only the team sees what you write below."),
            elegir: { label: E2("LO QUE VEN LAS DOS PERSONAS", "WHAT BOTH PEOPLE SEE"), items: Object.entries(MOTIVOS_TRASPASO).map(([x, v]) => { const l = E2(v.es, v.en); return { k: x, l: l.charAt(0).toUpperCase() + l.slice(1) }; }) } } : {}),
          nota: "interna", hacer: (m, e) => decidirCambio(k.id, false, m, tr ? motivoTraspaso(e) : undefined) }) },
      ];
    }
    // 0792 · Ofrece la inspección del estado y no la ha declarado: no sale. No se verifica nada aquí; el caso se cierra solo cuando la declara o deja de ofrecerla.
    if (k.queue === "lic" && "inspSin" in k && k.inspSin && n) {
      cuerpoB.push({ type: "note", tone: "warn", icon: "shield", t: E2("Ofrece la inspección del estado o de emisiones y no ha dicho que es inspector autorizado. No sale en su página ni se reserva, y su panel le dice qué hacer (Tus licencias). Escríbele: cuando la declare, su etiqueta llega aquí para verificarla y este caso se cierra solo.", "It offers the state inspection or emissions test and hasn’t said it is an authorized inspector. It doesn’t show on its page or get booked, and its panel says what to do (Your licenses). Write to them: once they declare it, their label comes here to be verified and this case closes on its own.") });
      cuerpoB.push({ type: "rows", k: E2("LO QUE NO SALE", "NOT SHOWING"), items: k.inspSin.servicios.map((x, i) => ({ key: `insp:${i}`, icon: "wrench", t: en ? x.en || x.es : x.es, compact: true, chev: false })) });
      acts = [{ l: E2("Ya le escribimos", "We wrote to them"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2("¿Qué hablaste con el taller?", "What did you discuss with the shop?"), sub: E2("El caso sale de la cola y no vuelve solo. Su inspección sigue sin salir hasta que se verifique su etiqueta.", "The case leaves the queue and doesn’t come back on its own. Its inspection stays hidden until its label is verified."), cta: E2("Cerrar el caso", "Close the case"),
        plantillas: [E2("Le explicamos cómo declararla", "We explained how to declare it"), E2("Dice que no es inspector autorizado", "They say they are not an authorized inspector")], nota: "interna", hacer: (m) => inspeccionAvisada(k.id, m) }) }];
    }
    if (k.queue === "lic" && "licencia" in k && k.licencia && n) {
      const l = k.licencia, est = ({ valid: [E2("Verificada", "Verified"), "var(--tl-open-text)"], expired: [E2("Vencida", "Expired"), "var(--tl-danger)"], not_found: [E2("No aparece", "Not found"), "var(--tl-danger)"], revoked: [E2("No aparece", "Not found"), "var(--tl-danger)"], sin_fecha: [E2("Falta la fecha", "Date missing"), "var(--tl-danger)"] } as Record<string, [string, string]>)[l.status] ?? [E2("Por verificar", "To verify"), "var(--tl-pro-ink)"];
      const loc = en ? "en-US" : "es-US", diaU = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("LICENCIA", "LICENSE"), v: l.title }, { k: E2("PUEDE", "ALLOWS"), v: l.can }, { k: E2("NÚMERO", "NUMBER"), v: l.number ? `${l.label} ${l.number}` : E2("No lo dio", "Not provided") }, { k: E2("ESTADO HOY", "STATUS TODAY"), v: est[0], fg: est[1] }, { k: E2("ÚLTIMA REVISIÓN", "LAST CHECK"), v: l.checked ? new Date(l.checked).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" }) : "—" }, ...(l.local ? [{ k: E2("QUIÉN LA DIO", "ISSUED BY"), v: l.dio ?? E2("No lo dijo", "Not provided") }, { k: E2("DIRECCIÓN DEL NEGOCIO", "BUSINESS ADDRESS"), v: n.address ?? E2("No la dio", "Not provided") }] : [{ k: E2("REGISTRO", "REGISTRY"), v: l.site }]), { k: E2("ESTADO QUE LA DA", "ISSUING STATE"), v: en ? estadoNombre(l.estado).en : estadoNombre(l.estado).es }, { k: l.recomprobar ? E2("SE VUELVE A COMPROBAR", "GETS CHECKED AGAIN") : E2("VENCE", "EXPIRES"), v: l.vence ? new Date(`${l.vence}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : l.noVence ? E2("No vence", "Does not expire") : "—" }, ...(l.dicha ? [{ k: E2("EL NEGOCIO DICE QUE VENCE", "THE BUSINESS SAYS IT EXPIRES"), v: diaU(l.dicha), fg: "var(--tl-pro-ink)" }] : []), ...(l.tramite ? [{ k: E2("TRÁMITE DE SU RENOVACIÓN", "RENEWAL APPLICATION"), v: l.tramite, fg: "var(--tl-pro-ink)" }] : []), ...(l.plazo ? [{ k: E2("SIN FECHA, CUENTA HASTA", "WITHOUT A DATE, COUNTS UNTIL"), v: diaU(l.plazo), fg: l.status === "sin_fecha" ? "var(--tl-danger)" : "var(--tl-pro-ink)" }] : []), ...(l.permiso.length ? [{ k: E2("CUMPLE EL PERMISO", "MEETS THE PERMIT"), v: l.permiso.map((x) => x === "dealer_autos" ? E2("Publicar carros en venta", "Listing cars for sale") : (en ? PERMISO_ETIQ[x]?.en : PERMISO_ETIQ[x]?.es) ?? x).join(" · ") }] : []), ...(l.status === "valid" && l.next ? [{ k: E2("PRÓXIMA REVISIÓN", "NEXT CHECK"), v: new Date(`${l.next}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }), fg: l.next < hoyEn() ? "var(--tl-danger)" : "var(--tl-pro-ink)" }] : [])] });
      if (l.tramite) cuerpoB.push({ type: "note", tone: "info", icon: "calendar", t: E2("Mandó su renovación con ese número de trámite. Compruébalo en el estado. Si sigue en curso, deja el caso abierto. «Verificada» sin fecha nueva cierra la renovación: sus carros quedan en pausa el día que venza.", "They sent the renewal with that application number. Check it with the state. If it is still in progress, leave the case open. “Verified” without a new date closes the renewal: their cars are paused the day it expires.") });
      // Permisos de comida (0690) · La da una autoridad local: la guía de su estado y su ciudad, con lo que está por confirmar a la vista (solo el equipo).
      if (l.guia.length) cuerpoB.push({ type: "rows", k: E2("QUIÉN DA ESTE PERMISO AHÍ", "WHO ISSUES THIS PERMIT THERE"), items: l.guia.map((g, i) => ({ key: `guia:${i}`, icon: "law", t: en ? g.quien.en : g.quien.es, s: `${g.ciudad ?? (en ? estadoNombre(l.estado).en : estadoNombre(l.estado).es)} · ${(en ? PERMISO_ETIQ[g.clase]?.en : PERMISO_ETIQ[g.clase]?.es) ?? g.clase}`, tag: g.confirmada ? E2("CONFIRMADA", "CONFIRMED") : E2("POR CONFIRMAR", "TO CONFIRM"), tone: g.confirmada ? "signal" : "action", chev: true, onClick: () => window.open(g.url, "_blank", "noopener") })) });
      if (l.chef) cuerpoB.push({ type: "rows", items: [{ key: "chef", icon: "law", t: E2("Chef privado", "Private chef"), s: E2("Cocina en casa del cliente: no sabemos si este permiso le aplica. Pregúntalo a quien lo da.", "Cooks at the client’s home: we don’t know if this permit applies. Ask whoever issues it."), tag: E2("POR CONFIRMAR SI APLICA", "TO CONFIRM IF IT APPLIES"), tone: "action" }] });
      if (l.local) cuerpoB.push({ type: "note", tone: "info", t: `${E2("No hay un registro único: compruébala con quien la dio. El número puede ser público: compara también el nombre y la dirección del negocio.", "There is no single registry: check it with whoever issued it. The number may be public: also compare the business’s name and address.")}${l.guia.some((g) => !g.confirmada) ? E2(" Lo que dice POR CONFIRMAR es una pista: nadie lo ha comprobado y el negocio no lo ve.", " What says TO CONFIRM is a lead: nobody has checked it and the business doesn’t see it.") : ""}${l.guia.length ? "" : E2(" No tenemos quién la da ahí: búscalo en la lista por estado.", " We don’t have who issues it there: look it up in the list by state.")}`, cta: E2("Autoridades por estado", "Authorities by state"), onCta: () => window.open(l.url, "_blank", "noopener") });
      else if (l.kind === "inspector_estatal") cuerpoB.push({ type: "note", tone: "info", t: E2("Es la etiqueta «Inspector autorizado por el estado» que el taller declaró: no lleva número. Compruébala con la autoridad de vehículos de su estado. Al verificarla, su inspección sale sola; si no aparece, sigue oculta y el taller lo ve.", "This is the “State-authorized inspector” label the shop declared: it has no number. Check it with its state’s vehicle authority. Once verified, its inspection shows on its own; if not found, it stays hidden and the shop is told."), cta: E2("Autoridades por estado", "Authorities by state"), onCta: () => window.open(l.url, "_blank", "noopener") });
      else cuerpoB.push({ type: "note", tone: "info", t: E2("Verifícala en el registro oficial del estado. Lo que decidas se ve en la ficha «Licencia» del negocio.", "Verify it in the official state registry. Your decision shows on the business's “License” page."), cta: E2("Abrir registro", "Open registry"), onCta: () => window.open(l.url, "_blank", "noopener") });
      if (l.kind === "usdot") cuerpoB.push({ type: "note", tone: "info", icon: "info", t: E2(NOTA_USDOT.equipo.es, NOTA_USDOT.equipo.en) });
      acts = [
        // Ninguna se da por buena sin fecha (1235): si no tiene una que siga en pie, solo sale «con vencimiento» o «no trae vencimiento» (el servidor y la base lo exigen).
        ...(l.kind === "inspector_estatal" ? [{ l: E2("Verificar etiqueta", "Verify label"), v: "action" as const, icon: "verified" as const, onClick: () => setConf({ titulo: E2("Verificar: Inspector autorizado por el estado", "Verify: State-authorized inspector"), sub: E2("Al verificarla, su inspección del estado y la de emisiones salen y se reservan. Queda en la auditoría.", "Once verified, its state inspection and emissions test show and can be booked. It stays in the audit log."), cta: E2("Verificar", "Verify"),
          plantillas: [E2("Está en el registro oficial", "It is in the official registry"), E2("Vimos su certificado vigente", "We saw their valid certificate")], nota: "interna", hacer: (m) => especialidadVerificar(n.id, "inspector_pa", true, m) }) }] : [
        ...(l.pideFecha ? [] : [{ l: E2("Verificada", "Verified"), v: "action" as const, icon: "verified" as const, onClick: () => run(() => decidirLicencia(k.id, "valid", "", { visto: l.visto }), () => ir({ caso: null })) }])]),
        // CA-7a (P5) · Con la fecha que dice el registro: ese día sus servicios dejan de salir solos y el negocio recibe sus avisos (30, 7 y 1 día).
        ...(l.kind === "inspector_estatal" ? [] : [
        { l: E2("Verificada con vencimiento", "Verified with expiration"), v: l.pideFecha ? "action" : undefined, icon: "calendar", onClick: () => setConf({ titulo: E2("¿Hasta cuándo vale?", "Until when is it valid?"), sub: l.local ? E2("Copia la fecha del documento o la que diga quien la emitió: no la calcules, no siempre vale un año. Si no trae ninguna, usa «El documento no trae vencimiento». Al pasar, lo que pide esta licencia deja de salir solo.", "Copy the date on the document or the one the issuer gives you: don’t work it out, it isn’t always valid for a year. If it has none, use “The document has no expiration date”. Once it passes, what needs this license stops showing on its own.") : E2("Copia la fecha del registro oficial. Al pasar, lo que pide esta licencia deja de salir solo.", "Copy the date from the official registry. Once it passes, what needs this license stops showing on its own."), cta: E2("Verificar", "Verify"), ini: l.local ? E2("Comprobada con quien la dio", "Checked with the issuer") : E2("Coincide con el registro oficial", "Matches the official registry"), valor: { k: E2("VENCE", "EXPIRES"), ini: fechaDeIso(l.dicha), max: 10, fecha: true }, nota: "interna", hacer: (m, _e, v) => decidirLicencia(k.id, "valid", m, { vence: v ?? "", visto: l.visto }) }) },
        // 1236 · Sin vencimiento en el documento: sale puesta la fecha de volver a comprobarla, a 12 meses en su ciudad (el equipo puede poner una más cercana; nunca más lejos).
        { l: E2(LIC_SIN_VENC.es, LIC_SIN_VENC.en), icon: "calendar", onClick: () => setConf({ titulo: E2("¿Cuándo se vuelve a comprobar?", "When does it get checked again?"), sub: E2("Solo si el documento no trae vencimiento. Se vuelve a comprobar a los 12 meses como mucho; puedes poner una fecha más cercana. Al pasar ese día, si nadie la comprobó, lo que pide esta licencia deja de salir solo.", "Only if the document has no expiration date. It gets checked again within 12 months; you can enter a closer date. Once that day passes, if nobody has checked it, what needs this license stops showing on its own."), cta: E2("Verificar", "Verify"), ini: l.local ? E2("Comprobada con quien la dio", "Checked with the issuer") : E2("Coincide con el registro oficial", "Matches the official registry"), valor: { k: E2("SE VUELVE A COMPROBAR", "GETS CHECKED AGAIN"), ini: fechaDeIso(l.tope), max: 10, fecha: true }, nota: "interna", hacer: (m, _e, v) => decidirLicencia(k.id, "valid", m, { vence: v ?? "", visto: l.visto, sinVence: true }) }) },
        { l: E2("Vencida", "Expired"), icon: "clock", onClick: () => setConf({ titulo: l.local ? E2("¿Qué dijo quien la dio?", "What did the issuer say?") : E2("¿Qué dice el registro?", "What does the registry say?"), nota: "interna", hacer: (m) => decidirLicencia(k.id, "expired", m, { visto: l.visto }) }) }]),
        { l: E2("No aparece", "Not found"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2("¿Qué buscaste y dónde?", "What did you search and where?"), sub: E2("El negocio ve la opción que elijas arriba; lo que escribas solo lo ve el equipo.", "The business sees the option you pick above; only the team sees what you write."), peligro: true, elegir: { label: E2("LO QUE VE EL NEGOCIO", "WHAT THE BUSINESS SEES"), ini: "no_aparece", items: Object.entries(LIC_MOTIVO).filter(([x]) => x !== "vencida").map(([x, t]) => ({ k: x, l: en ? t.boton.en : t.boton.es })) }, nota: "interna", hacer: (m, e) => decidirLicencia(k.id, "not_found", m, { razon: e, visto: l.visto }) }) },
      ];
    }
    if (k.queue === "medios" && "video" in k && n) {
      // C-001 · Video de presentación: se mira entero (con controles) antes de decidir.
      extra = k.video ? (
        <div style={{ position: "relative", height: 300, flexShrink: 0, borderRadius: 18, overflow: "hidden", background: "var(--tl-ink)" }}>
          <video src={k.video.src} poster={k.video.poster} controls playsInline preload="metadata" data-video-caso style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
          <span style={{ position: "absolute", left: 10, top: 10, padding: "4px 8px", borderRadius: 7, background: "rgba(11,14,18,.75)", color: "var(--tl-white)", font: "800 9.5px 'JetBrains Mono',monospace", letterSpacing: ".1em" }}>{`VIDEO · ${Math.round(k.video.segundos)} S`}</span>
        </div>) : null;
      cuerpoB.push({ type: "note", tone: "info", t: E2("Revisa que sea del mismo negocio, que se vea su trabajo o su local y que no tenga música de otros artistas. Mientras decides, su tarjeta y su página siguen con la foto de portada.", "Check it is from the same business, shows their work or place and has no music by other artists. While you decide, their card and page keep the cover photo.") });
      if (k.video && !k.video.pro) cuerpoB.push({ type: "note", tone: "warn", t: E2("El negocio ya no es Pro: aunque lo apruebes, el video no sale hasta que vuelva a Pro.", "The business is no longer Pro: even if you approve it, the video won’t show until it is Pro again.") });
      acts = k.video?.status === "revision" ? [
        { l: E2("Aprobar video", "Approve video"), v: "action", icon: "check", onClick: () => run(() => decidirVideo(k.id, "aprobar", ""), () => ir({ caso: null })) },
        { l: E2("No aprobar", "Do not approve"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2("¿Por qué no se aprueba?", "Why is it not approved?"), plantillas: P.video, peligro: true, nota: "persona", hacer: (m) => decidirVideo(k.id, "rechazar", m) }) },
        retenerAcc(k.id, { setConf, E2, video: true }),
      ] : [];
    }
    if (k.queue === "medios" && "foto" in k && n) {
      extra = k.foto ? (
        <div style={{ position: "relative", height: 220, borderRadius: 18, backgroundImage: fotoFondo(k.foto.url, 540), backgroundSize: "cover", backgroundPosition: "center", backgroundColor: "var(--tl-photo-bg)" }}>
          <span style={{ position: "absolute", left: 10, bottom: 10, padding: "4px 8px", borderRadius: 7, background: "rgba(11,14,18,.75)", color: "var(--tl-white)", font: "800 9.5px 'JetBrains Mono',monospace", letterSpacing: ".1em" }}>{k.foto.oculta ? E2("OCULTA MIENTRAS DECIDES", "HIDDEN WHILE YOU DECIDE") : E2("REPORTADA POR UN VECINO", "REPORTED BY A NEIGHBOR")}</span>
        </div>) : null;
      const MOT: Record<string, string> = { no_es: E2("No es de este negocio", "Not from this business"), inapropiado: E2("Contenido inapropiado", "Inappropriate content"), datos: E2("Muestra datos personales", "Shows personal data"), spam: E2("Es publicidad o spam", "It's advertising or spam"), otro: E2("Otro motivo", "Other reason") };
      const r0 = k.reportes[0];
      cuerpoB.push({ type: "note", tone: "warn", t: `${E2("Reportada por un vecino", "Reported by a neighbor")}: ${MOT[r0?.reason ?? "otro"]}${r0?.note ? ` · «${r0.note}»` : ""}${k.reportes.length > 1 ? E2(` · ${k.reportes.length} reportes`, ` · ${k.reportes.length} reports`) : ""} · ${k.foto?.oculta ? E2("Está oculta (nadie la ve) mientras decides: «Está bien» la publica; «Quitar foto» la deja rechazada.", "It is hidden (nobody sees it) while you decide: “It's fine” publishes it; “Remove photo” leaves it rejected.") : E2("Sigue visible mientras decides.", "It stays visible while you decide.")}` });
      const unica = (k.foto?.visibles ?? 0) <= 1 && !k.foto?.oculta;
      if (unica) cuerpoB.push({ type: "note", tone: "info", icon: "image", t: E2("Es la única foto visible: si la quitas, la página queda sin fotos y el dueño recibe el aviso.", "It's the only visible photo: if you remove it, the page has no photos and the owner is notified.") });
      acts = [
        { l: E2("Está bien", "It's fine"), v: "action", icon: "check", onClick: () => run(() => decidirMedios(k.id, "mantener", ""), () => ir({ caso: null })) },
        retenerAcc(k.id, { setConf, E2 }),
        { l: E2("Quitar foto", "Remove photo"), v: "danger", icon: "trash", onClick: () => setConf({ titulo: E2("¿Por qué se quita?", "Why is it removed?"), plantillas: P.foto, peligro: true, nota: "persona", hacer: (m) => decidirMedios(k.id, "quitar", m) }) },
      ];
    }
    // 23 dic (S-73) · Una ayuda resuelta: cómo se resolvió, y el texto y las fotos solo si se reabre con motivo (10 minutos; queda en la auditoría).
    const reabrirAyuda = (h: { hid: string; tapada: boolean; resolucion: string | null; salud: boolean }): Bloque[] => !h.tapada ? [] : h.salud ? [{ type: "note", tone: "warn", icon: "lock", t: `${E2("Ayuda de Salud", "Health request")}. ${E2("Qué pasó, lo que escribieron y sus fotos son datos de salud: para verlos escribe por qué los necesitas. Queda en la auditoría y vale 10 minutos.", "What happened, what they wrote and their photos are health data: to view them, write why you need them. It stays in the audit log and lasts 10 minutes.")}` },
        { type: "acts", items: [{ l: E2("Ver con motivo", "View with a reason"), v: "secondary", icon: "lock", off: false, onClick: () => setConf(verSalud(h.hid)) }] }] : [
      ...(h.resolucion ? [{ type: "note", tone: "ok", icon: "check", t: `${E2("CÓMO SE RESOLVIÓ", "HOW IT WAS RESOLVED")} · «${h.resolucion}»` } satisfies Bloque] : []),
      { type: "note", tone: "warn", icon: "lock", t: `${E2("Ayuda resuelta: este es el resumen", "Resolved request: this is the summary")}. ${E2("Para ver otra vez lo que escribieron y sus fotos, reábrela con un motivo. Queda en la auditoría y vale 10 minutos.", "To see what they wrote and their photos again, reopen it with a reason. It stays in the audit log and lasts 10 minutes.")}` },
        { type: "acts", items: [{ l: E2("Reabrir con motivo", "Reopen with a reason"), v: "secondary", icon: "lock", off: false, onClick: () => setConf({ titulo: E2("Reabrir para leer", "Reopen to read"), cta: E2("Reabrir", "Reopen"), sub: E2("El motivo queda en la auditoría con tu nombre. Se abre solo para ti durante 10 minutos; lo que se decidió no cambia.", "The reason stays in the audit log with your name. It opens only for you for 10 minutes; what was decided does not change."),
          plantillas: [E2("El cliente volvió a escribir por esta ayuda.", "The customer wrote again about this request."), E2("Hay que revisar cómo se resolvió esta ayuda.", "How this request was resolved needs a review.")], nota: "interna", hacer: async (m) => { const r = await verFotosSalud(h.hid, m); quedarse.current = r.ok; return r; } }) }] },
    ];
    // Toda ayuda que no es de un pedido de comida usa esta vista (citas, mercado, apartados, fiestas, viajes, noche e inscripciones; 4eg:
    // antes fiestas, viajes y noche caían en la vista del pedido de comida). También las colas «Cuidado de niños» y «No me dejan cancelar».
    if ((k.queue === "sop" || k.queue === "cuidado" || k.queue === "salir" || k.queue === "estafa") && "ayuda" in k && k.ayuda && k.ayuda.k !== "order") {
      // Ayuda con una cita (3e): qué pasó, qué quiere y cuánto, su nota y fotos, la decisión del negocio y lo que se puede
      // devolver a la tarjeta (el depósito pagado en la app). Resolver con monto devuelve a la tarjeta.
      const h = k.ayuda;
      // 22 dic (S4) · media: la cita está en marcha, se rebaja al cerrar. noAt: no lo atendieron (dar la razón cancela). abierta: el dinero espera.
      const media = h.etapa === "media", noAt = h.reason === "noatendio" && h.etapa === "sin", nadie = h.reason === "noatendio" && h.casa /* 31 dic · «No ha llegado nadie» */, siF = h.reason === "sifui", abierta = !noAt && (h.etapa === "sin" || h.etapa === "otra"), ac = h.acuerdo, rebaja = !!ac || media;
      const DEC: Record<string, string> = siF ? h.casa ? { ok: E2("Dijo que sí estuvo", "Said they were there"), no: E2("Dice que no había nadie", "Says nobody was there") } : { ok: E2("Dijo que sí llegó", "Said they came"), no: E2("Dice que no llegó", "Says they did not come") } : nadie ? { ok: E2("Aceptó que no llegó", "Accepted that nobody came"), no: E2("Dice que sí estuvo", "Says they were there") } : { ok: E2("Aceptó", "Accepted"), alt: rebaja ? E2(`Propuso rebajar $${((h.offer ?? 0) / 100).toFixed(2)}`, `Offered $${((h.offer ?? 0) / 100).toFixed(2)} off`) : E2(`Propuso devolver $${((h.offer ?? 0) / 100).toFixed(2)}`, `Offered to refund $${((h.offer ?? 0) / 100).toFixed(2)}`), no: E2("Dijo que no puede", "Said they can't") };
      const usd = (c: number) => `$${(c / 100).toFixed(2)}`, dinero = "puedeDinero" in k && !!k.puedeDinero;
      // El monto de la hoja es el TOTAL del caso: lo que ya salió por él (si Stripe rechazó una parte) y, hasta lo que queda, lo que pide la persona.
      const salido = h.ya?.salido ?? 0, tope = salido + (!salido || h.ya?.sigue ? h.pago : 0), totalCaso = Math.max(salido, Math.min(h.amount ?? tope, tope));
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("SOLICITUD", "REQUEST"), v: h.number }, { k: h.k === "visit" ? E2("VISITA", "VISIT") : h.k === "market_order" ? E2("PEDIDO", "ORDER") : h.k === "hold" ? E2("APARTADO", "HOLD") : h.k === "party" ? E2("FIESTA", "PARTY") : h.k === "trip" ? E2("VIAJE", "TRIP") : h.k === "night" ? E2("NOCHE", "NIGHT") : h.k === "enrollment" ? E2("INSCRIPCIÓN", "ENROLLMENT") : h.k === "tickets" ? E2("ORDEN DE BOLETOS", "TICKET ORDER") : E2("CITA", "APPOINTMENT"), v: `${h.num}${h.svc ? ` · ${h.svc}` : ""}${h.k === "visit" || h.total == null ? "" : ` · ${h.desde ? precioCitaL(h.total, h, !en) : usd(h.aprobado ?? h.total)}`}` }, { k: E2("CLIENTE", "CUSTOMER"), v: h.quien }, { k: E2("QUÉ PASÓ", "WHAT HAPPENED"), v: h.reason == null ? E2("Se ve con motivo", "Shown with a reason") : motivoAyuda(E2, h.reason, h.k === "market_order" ? "merc" : h.k === "hold" ? "tienda" : rubroMotivo(h.reason, h.casa, h.rub)) },
        { k: E2("QUÉ QUIERE", "WHAT THEY WANT"), v: `${rebaja && h.wants === "devolver" ? E2("Que le rebajen", "A lower price") : noAt ? E2("Que no lo dejen esperando", "To be seen or refunded") : quiereAyuda(E2, h.wants)}${h.amount ? ` · ${usd(h.amount)}` : ""}` }, { k: E2("DEVOLVIBLE A LA TARJETA", "REFUNDABLE TO CARD"), v: media ? E2("Nada ahora: se rebaja al cerrar", "Nothing now: taken off at closing") : h.mes?.que === "cobrado" && h.pago ? E2(`${usd(h.pago)} de ${usd(h.mes.cobrado)} cobrados por ese mes de su plan`, `${usd(h.pago)} of ${usd(h.mes.cobrado)} charged for that month of their plan`) : h.mes && !h.pago ? E2("Nada ahora", "Nothing now") : k.devBoletos && !k.devBoletos.opciones.length ? E2("Nada ahora", "Nothing now") : h.banco === "disputa" ? E2("Nada: en disputa con el banco", "Nothing: in dispute with the bank") : h.banco && !h.pago ? E2("Nada: ya lo devolvió el banco", "Nothing: the bank already returned it") : h.pago ? `${usd(h.pago)} (${h.k === "trip" ? E2("el viaje", "the trip") : h.k === "tickets" ? E2("lo cobrado", "the amount charged") : h.k === "appointment" ? E2("lo que queda de lo cobrado en la app en toda la cita", "what is left of what was charged in the app across the whole booking") : h.k === "market_order" ? h.otros > 0 ? E2(`de un cobro; otros ${usd(h.otros)}, desde Transacciones`, `from one charge; another ${usd(h.otros)}, from Transactions`) : E2("lo cobrado en la app", "what was charged in the app") : E2("depósito", "deposit")})` : h.retCamino ? E2(`Nada cobrado: ${usd(h.retCamino)} solo retenidos`, `Nothing charged: ${usd(h.retCamino)} only on hold`) : h.rub === "salud" || h.rub === "pro" || h.rub === "fe" || h.rub === "inm" || h.rub === "dealer" ? E2("Nada: no se cobra en la app", "Nothing: not charged in the app") : h.dePlan ? E2("Nada: esta visita la paga su plan", "Nothing: their plan pays for this visit") : nadie ? E2("Nada: no pagó en la app", "Nothing: not paid in the app"): E2("Nada: pagó en el local", "Nothing: paid in store") }] });
      // S-111 · La visita de un plan que sí se dio: lo cobrado de verdad por su mes, y por qué no si no se puede.
      if (h.mes && h.status !== "resolved") { const t = hayDelMes(h.mes, "equipo"); cuerpoB.push({ type: "note", tone: h.pago ? "info" : "warn", icon: "card", t: `${E2(t.es, t.en)}${h.mes.que === "no_se_sabe" ? E2(" Mira los cobros en Transacciones, con el número del plan, y devuelve desde ahí si toca.", " Check the charges in Transactions, with the plan number, and refund from there if it applies.") : ""}${h.aparte ? E2(` Además pagó ${usd(h.aparte)} aparte en esa visita: eso se devuelve desde Transacciones.`, ` They also paid ${usd(h.aparte)} separately on that visit: refund that from Transactions.`) : ""}` }); }
      // 24 dic · Boletos sin nada que devolver ahora (en disputa, en camino, ya vuelve sola): se dice por qué, en vez de quitar el botón y callar.
      if (k.devBoletos?.aviso && !k.devBoletos.opciones.length) cuerpoB.push({ type: "note", tone: "info", icon: "card", t: E2(k.devBoletos.aviso.es, k.devBoletos.aviso.en) });
      cuerpoB.push(...reabrirAyuda(h));
      if (h.body) cuerpoB.push({ type: "note", tone: "ink", icon: "quote", t: E2(`LO QUE CUENTA · «${h.body}»`, `WHAT THEY SAY · “${h.body}”`) });
      // 9j · «Vidrio roto»: en Salud, qué pasó, lo escrito y las fotos salen de la base solo con el motivo (reabrirAyuda).
      if (h.fotos.length) cuerpoB.push({ type: "photos", k: E2("SUS FOTOS", "THEIR PHOTOS"), cols: 4, items: h.fotos.map((u) => ({ bg: `url(${u})`, key: u, onClick: () => window.open(u, "_blank", "noopener") })) });
      const fecha = (iso: string) => horaAdmin(iso, en);
      // HGR-4 · El caso es por la garantía del trabajo: con lo que cubre.
      if ("garantia" in k && k.garantia) cuerpoB.push({ type: "note", tone: "warn", icon: "shield", t: textoGarantia(E2, !en, k.garantia) });
      if (h.ampliada && h.antes) {
        const x = h.antes, dijo = x.resolution ?? x.reply;
        cuerpoB.push({ type: "note", tone: "ink", icon: "clock", t: `${E2(`AMPLIADA EL ${fecha(h.ampliada)}. Arriba, lo de ahora. ANTES`, `ADDED TO ON ${fecha(h.ampliada)}. Above: the request now. BEFORE`)} (${fecha(x.at)}): ${motivoAyuda(E2, x.reason, h.rub)} · ${quiereAyuda(E2, x.wants)}${x.amount ? ` · ${usd(x.amount)}` : ""} · «${x.body}»${dijo ? ` · ${x.resolution ? E2("Se resolvió", "Resolved") : E2("El negocio respondió", "The business replied")}: «${dijo}»` : ""}` });
        if (x.fotos.length) cuerpoB.push({ type: "photos", k: E2("SUS FOTOS DE ANTES", "THEIR EARLIER PHOTOS"), cols: 4, items: x.fotos.map((u) => ({ bg: `url(${u})`, key: u, onClick: () => window.open(u, "_blank", "noopener") })) });
      }
      if (ac) cuerpoB.push({ type: "note", tone: ac.estado === "cancelled" ? "warn" : "ok", icon: "dollar", t: ac.estado === "agreed" ? E2(`Rebaja acordada: ${usd(ac.monto)}, se aplica al cerrar la cita.`, `Agreed reduction: ${usd(ac.monto)}, applied when the booking closes.`)
        : ac.estado === "applied" ? `${E2(`Rebaja de ${usd(ac.monto)} aplicada al cerrar.`, `${usd(ac.monto)} reduction applied at closing.`)}${ac.devuelve > 0 ? E2(` Vuelven ${usd(ac.devuelve)} a su tarjeta.`, ` ${usd(ac.devuelve)} goes back to their card.`) : ""}` : E2("Rebaja cancelada: la cita no se dio.", "Reduction cancelled: the booking did not happen.") });
      if (h.status !== "resolved" && media && !ac) cuerpoB.push({ type: "note", tone: "warn", icon: "card", t: E2(`La cita está en marcha: hoy no se devuelve nada. Lo que decidas se rebaja del total al cerrar (hasta ${usd(h.tope ?? 0)}).`, `The booking is still going: nothing is refunded today. What you decide comes off the total at closing (up to ${usd(h.tope ?? 0)}).`) });
      if (h.status !== "resolved" && noAt) cuerpoB.push({ type: "note", tone: "warn", icon: "card", t: nadie ? `${E2("El negocio marcó «Llegué» y la persona dice que no hay nadie. Mira los mensajes, las fotos y la hora en que lo marcó.", "The business marked “I arrived” and they say nobody is there. Look at the messages, the photos and the time it was marked.")} ${nadie && h.dePlan ? E2("Si le das la razón, la visita se cancela y se pone otra sin costo.", "If you side with them, the visit is cancelled and another one is set at no cost.") : h.pago > 0 ? E2(`Si le das la razón, la visita se cancela y vuelve todo lo pagado (${usd(h.pago)}).`, `If you side with them, the visit is cancelled and everything paid (${usd(h.pago)}) goes back.`) : h.banco ? E2("Si le das la razón, la visita se cancela y el dinero lo decide el banco.", "If you side with them, the visit is cancelled and the bank decides on the money.") : E2("Si le das la razón, la visita se cancela. No pagó nada en la app.", "If you side with them, the visit is cancelled. They paid nothing in the app.")} ${E2("Si se resuelve con un mensaje, la visita sigue.", "If you resolve it with a message, the visit goes on.")}` : h.pago > 0 ? E2(`No lo atendieron: si le das la razón, la cita se cancela y se devuelve todo lo pagado (${usd(h.pago)}).`, `They were not seen: if you side with them, the booking is cancelled and everything paid (${usd(h.pago)}) is refunded.`) : E2("No lo atendieron y no pagó nada en la app: si le das la razón, la cita se cancela.", "They were not seen and paid nothing in the app: if you side with them, the booking is cancelled.") });
      // 24 dic · «No pude entrar»: lo que dijo el negocio, con su foto. El cliente había avisado que no estaría.
      const u = h.ausencia, porQue = u && esMotivoEntrar(u.motivo) ? MOTIVOS_ENTRAR[u.motivo] : null;
      if (u) { cuerpoB.push({ type: "note", tone: "info", icon: "chat", t: E2(`EL NEGOCIO NO PUDO ENTRAR · ${porQue?.es ?? "sin motivo"} · «${u.nota ?? ""}». El cliente había avisado que no estaría y dejó cómo entrar.`, `THE BUSINESS COULD NOT GET IN · ${porQue?.en ?? "no reason"} · “${u.nota ?? ""}”. The customer had said they would be out and left a way in.`) });
        if (u.foto) cuerpoB.push({ type: "photos", k: E2("FOTO DEL NEGOCIO", "PHOTO FROM THE BUSINESS"), cols: 4, items: [{ bg: `url(/api/medios/privada/${u.foto})`, key: u.foto, onClick: () => window.open(`/api/medios/privada/${u.foto}`, "_blank", "noopener") }] }); }
      if (h.status !== "resolved" && siF && u) cuerpoB.push({ type: "note", tone: "warn", icon: "card", t: h.vuelve ? `${E2("El cliente dice que no fue así.", "The customer says that is not right.")} ${h.pago > 0 ? E2(`Su depósito (${usd(h.pago)}) vuelve solo a su tarjeta: había avisado y dejó cómo entrar. No hace falta devolverlo desde aquí.`, `Their deposit (${usd(h.pago)}) goes back to their card by itself: they had said so and left a way in. There is no need to refund it from here.`) : E2("No queda depósito por devolver: aquí se revisa lo que pasó.", "There is no deposit left to refund: review what happened here.")}` : h.pago > 0 ? E2(`El cliente dice que no fue así. El depósito (${usd(h.pago)}) está detenido. Si no queda claro que no se podía entrar, vuelve completo al cliente.`, `The customer says that is not right. The deposit (${usd(h.pago)}) is on hold. If it is not clear that there was no way in, all of it goes back to the customer.`) : E2("El cliente dice que no fue así. No pagó nada en la app: aquí solo se contesta.", "The customer says that is not right. They paid nothing in the app: from here you can only reply.") });
      else if (h.status !== "resolved" && siF && h.casa) cuerpoB.push({ type: "note", tone: "warn", icon: "card", t: h.pago > 0 ? E2(`El negocio marcó «No había nadie» y la persona dice que sí estuvo. El depósito (${usd(h.pago)}) está detenido. Mira lo que muestran los dos: mensajes, fotos y la hora. Si nadie muestra nada, vuelve completo a la persona.`, `The business marked “Nobody home” and they say they were there. The deposit (${usd(h.pago)}) is on hold. Look at what both show: messages, photos and the time. If neither shows anything, all of it goes back to the customer.`) : E2("El negocio marcó «No había nadie» y la persona dice que sí estuvo. No pagó nada en la app: aquí solo se contesta.", "The business marked “Nobody home” and they say they were there. They paid nothing in the app: from here you can only reply.") });
      else if (h.status !== "resolved" && siF) cuerpoB.push({ type: "note", tone: "warn", icon: "card", t: h.pago > 0 ? E2(`El negocio marcó «No llegó» y la persona dice que sí fue. El depósito (${usd(h.pago)}) está detenido. Mira lo que muestran los dos: mensajes, fotos y la hora. Si nadie muestra nada, vuelve completo a la persona.`, `The business marked a no-show and they say they came. The deposit (${usd(h.pago)}) is on hold. Look at what both show: messages, photos and the time. If neither shows anything, all of it goes back to the customer.`) : E2("El negocio marcó «No llegó» y la persona dice que sí fue. No pagó nada en la app: aquí solo se contesta.", "The business marked a no-show and they say they came. They paid nothing in the app: from here you can only reply.") });
      if (h.status !== "resolved" && abierta) cuerpoB.push({ type: "note", tone: "warn", icon: "clock", t: E2("La cita sigue abierta: el dinero se ve cuando termine.", "The booking is still open: money is handled when it ends.") });
      if (h.deOtro && h.status !== "resolved") cuerpoB.push({ type: "note", tone: "info", icon: "store", t: E2("El negocio cambió de dueño después de esta venta: la resuelve el equipo. No se repone; si toca, se devuelve.", "The business changed owners after this sale: the team resolves it. It is not replaced; if it applies, it is refunded.") });
      if (!h.tapada && !(h.deOtro && !h.reply)) cuerpoB.push(h.reply ? { type: "note", tone: "info", icon: "chat", t: `${E2("RESPUESTA DEL NEGOCIO", "BUSINESS REPLY")} · ${DEC[h.decision ?? ""] ?? E2("Respondió", "Replied")} · «${h.reply}»${h.escalated_by === "user" ? E2(" · el cliente pidió que lo revisemos", " · the customer asked us to review it") : ""}` } : k.queue === "estafa" || (h.escalated_by === "system" && (k.queue !== "sop" || h.k === "tickets")) ? { type: "note", tone: "warn", icon: "warning", t: E2("Vino directo a To'Latino: no espera al negocio.", "It came straight to To'Latino: it doesn't wait for the business.") } : { type: "note", tone: "warn", icon: "clock", t: E2(`El negocio no respondió en ${horasTxt(h.plazoH, true)}.`, `The business didn't reply within ${horasTxt(h.plazoH, false)}.`) });
      if (h.banco) cuerpoB.push({ type: "note", tone: "warn", icon: "warning", t: h.banco === "disputa" ? E2("El banco tiene una disputa de este cobro: no se devuelve nada hasta que la cierre. Está en Colas › Disputas con el banco.", "The bank has a dispute on this charge: nothing is refunded until it closes. It is in Queues › Bank disputes.") : h.banco === "parte" && h.k === "market_order" ? E2("El banco tiene una disputa de uno de los cobros de este pedido: ese no se devuelve hasta que la cierre. Aquí se puede devolver el otro.", "The bank has a dispute on one of this order’s charges: that one is not refunded until it closes. The other one can be refunded here.") : h.banco === "parte" ? E2("El banco tiene una disputa de uno de los cobros de esta cita: ese no se devuelve hasta que la cierre. Los demás, sí.", "The bank has a dispute on one of this booking’s charges: that one is not refunded until it closes. The others can be.") : h.pago > 0 ? E2("El banco ya devolvió una parte de este cobro: aquí solo queda el resto.", "The bank already returned part of this charge: only the rest is left here.") : E2("El banco ya le devolvió este cobro a quien pagó: no queda nada por devolver.", "The bank already returned this charge to the payer: there is nothing left to refund.") }); // S-98
      if (h.status !== "resolved" && h.mesa) cuerpoB.push({ type: "note", tone: "warn", icon: "card", t: h.mesa.a ? E2(`El depósito de ${usd(h.mesa.monto)} ya se decidió: ${h.mesa.a === "cliente" ? "vuelve al cliente" : "se cobra para el local"}. Falta terminar el caso.`, `The ${usd(h.mesa.monto)} deposit was already decided: ${h.mesa.a === "cliente" ? "it goes back to the customer" : "it is charged for the venue"}. The case still has to be finished.`)
        : E2(`El depósito de ${usd(h.mesa.monto)} está solo retenido. Al resolver se elige: vuelve al cliente o se cobra para el local. Lo decide quien puede mover dinero.`, `The ${usd(h.mesa.monto)} deposit is only on hold. When resolving you choose: back to the customer or charged for the venue. Someone who can move money decides it.`) });
      if (h.retCamino) cuerpoB.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Su pago está retenido ($${(h.retCamino / 100).toFixed(2)}) y el pedido sigue en camino: no hay nada cobrado que devolver. Lo cierra el negocio desde su panel con «No se pudo entregar» › «No pudimos llevarlo», y la retención se suelta entera.`, `Their payment is on hold ($${(h.retCamino / 100).toFixed(2)}) and the order is still on its way: there is no charge to refund. The business closes it from their panel with “Could not deliver” › “We could not deliver it”, and the whole hold is released.`) });
      cuerpoB.push(...copBloques);
      // 4if · «Posible estafa»: lo que está en pausa, lo que vio la persona al pedir (la copia) y sus otras ayudas directas; decidir sin dinero.
      const pz = "pausa" in k ? k.pausa : null;
      if (k.queue === "estafa" && pz) {
        const cp = pz.copia as { rent?: number; dep?: number; moveIn?: number; price?: number; otd?: number; item?: string; que?: string } | null;
        cuerpoB.push({ type: "kv", cols: 3, items: [{ k: E2("EN PAUSA", "PAUSED"), v: pz.kind ? `${pz.item ?? "—"} · ${pz.fin ? E2("reanudada", "resumed") : pz.vivo ? E2("se ve", "visible") : E2("no se ve", "not visible")}` : E2("Nada (ya no se veía)", "Nothing (it was no longer visible)"), fg: pz.kind && !pz.fin ? "var(--tl-danger)" : undefined },
          { k: E2("LO QUE VIO AL PEDIR", "WHAT THEY SAW WHEN ASKING"), v: cp ? [cp.moveIn != null ? E2(`Para mudarse ${usd(cp.moveIn)}`, `Move-in ${usd(cp.moveIn)}`) : null, cp.rent != null ? E2(`renta ${usd(cp.rent)}`, `rent ${usd(cp.rent)}`) : null, cp.dep != null ? E2(`depósito ${usd(cp.dep)}`, `deposit ${usd(cp.dep)}`) : null, cp.otd != null ? E2(`En la puerta ${usd(cp.otd)}`, `Out the door ${usd(cp.otd)}`) : null, cp.price != null && cp.otd == null ? E2(`precio ${usd(cp.price)}`, `price ${usd(cp.price)}`) : null].filter(Boolean).join(" · ") || "—" : "—" },
          { k: E2("OTRAS EN 90 DÍAS", "OTHERS IN 90 DAYS"), v: String(pz.otras), fg: pz.otras > 0 ? "var(--tl-danger)" : undefined }] });
      }
      const plant = [E2("Revisamos la cita y tus fotos: tienes razón. Te devolvemos lo cobrado de más.", "We reviewed the appointment and your photos: you're right. We're refunding the overcharge."), E2("Hablamos con el negocio: te dan otra cita para arreglarlo sin cargo.", "We talked to the business: they'll give you another appointment to fix it at no charge."), E2("Revisamos la cita: el servicio fue el publicado. Gracias por avisar.", "We reviewed the appointment: the service was as listed. Thanks for letting us know.")];
      // S-46 · Iglesias: antes de confirmar se lee a cuántas personas se les cancela lo que tenían por delante.
      const nCx = "personasEstafa" in k ? Number(k.personasEstafa ?? 0) : 0;
      const personasCx = nCx ? E2(` Se cancela lo pendiente de ${nCx} ${nCx === 1 ? "persona" : "personas"} y se les avisa, sin decir por qué. No se puede deshacer.`, ` What ${nCx} ${nCx === 1 ? "person has" : "people have"} coming up is cancelled and they are told, without saying why. This can’t be undone.`) : "";
      if (k.queue === "estafa") acts = [
        { l: E2("Sancionar", "Sanction"), v: "danger", icon: "warning", onClick: () => setConf({ titulo: E2("¿Qué encontraste?", "What did you find?"), sub: E2("Lo pausado queda fuera de su página y el negocio recibe una advertencia con un aviso fijo. Tu respuesta la ve solo la persona. No se devuelve dinero desde aquí: no pasó por la app.", "What's paused stays off their page and the business gets a warning with a fixed notice. Only the person sees your reply. No money is refunded from here: it didn't go through the app.") + personasCx, cta: E2("Sancionar", "Sanction"), peligro: true,
          plantillas: [E2("Revisamos tus fotos: te cobraron por ver. En To'Latino ver es gratis; el anuncio queda fuera y el negocio tiene una advertencia.", "We reviewed your photos: you were charged to view. On To'Latino viewing is free; the listing is removed and the business has a warning."), E2("Revisamos tus fotos y lo publicado: pidieron más de lo publicado para mudarte. El anuncio queda fuera y el negocio tiene una advertencia.", "We reviewed your photos and the listing: they asked for more than listed to move in. The listing is removed and the business has a warning."), E2("La ayuda de la iglesia es gratis. Revisamos lo que nos mandaste: «Pedir fecha» queda fuera y el lugar tiene una advertencia.", "Church help is free. We reviewed what you sent: “Request a date” is removed and the place has a warning.")], nota: "persona", hacer: (m) => decidirEstafa(k.id, "sancion", m) }) },
        { l: E2("Sin acción · se ve otra vez", "No action · show again"), v: "secondary", icon: "check", onClick: () => setConf({ titulo: E2("¿Qué encontraste?", "What did you find?"), sub: E2("Lo pausado vuelve a verse y el caso se cierra. Tu respuesta la ve solo la persona.", "What's paused shows again and the case closes. Only the person sees your reply."), cta: E2("Cerrar sin acción", "Close with no action"),
          plantillas: [E2("Revisamos tus fotos y lo publicado: lo que te pidieron era lo publicado (primer mes y depósito).", "We reviewed your photos and the listing: what they asked for was what was listed (first month and deposit)."), E2("Hablamos con el negocio y lo corrigió; te devolvió lo cobrado.", "We talked to the business and they fixed it; they refunded what they charged."), E2("No encontramos un cobro por ver en lo que nos mandaste. Si tienes otra prueba, escríbenos.", "We didn't find a viewing charge in what you sent. If you have other proof, write to us.")], nota: "persona", hacer: (m) => decidirEstafa(k.id, "sin_accion", m) }) },
        ...(pz && pz.kind ? [pz.fin || pz.vivo ? { l: E2("Pausar mientras decides", "Pause while you decide"), v: "ghost", icon: "close", onClick: () => setConf({ titulo: E2("¿Por qué se pausa?", "Why is it paused?"), sub: E2("Sale de su página hasta que decidas. Queda en la auditoría.", "It leaves their page until you decide. It stays in the audit log."), cta: E2("Pausar", "Pause"), plantillas: [E2("Mientras revisamos la solicitud.", "While we review the request.")], nota: "interna", hacer: (m) => pausaEstafa(k.id, true, m) }) }
          : { l: E2("Reanudar mientras decides", "Resume while you decide"), v: "ghost", icon: "check", onClick: () => setConf({ titulo: E2("¿Por qué se vuelve a mostrar?", "Why is it shown again?"), sub: E2("Se ve otra vez; el caso sigue abierto. Queda en la auditoría.", "It's visible again; the case stays open. It stays in the audit log."), cta: E2("Reanudar", "Resume"), plantillas: [E2("El negocio ya mandó pruebas; lo vemos con calma.", "The business already sent proof; we'll review it carefully.")], nota: "interna", hacer: (m) => pausaEstafa(k.id, false, m) }) }] : []),
        { l: E2("Ver el cliente", "View the customer"), icon: "users", onClick: () => router.push(`/admin/usuarios/${h.uid}`) },
      ];
      // No-1 (Noche) · Una mesa en revisión con el depósito solo retenido: se elige a quién va, sin nada marcado; sin el permiso de dinero no se resuelve desde aquí.
      else if (h.mesa) acts = [
        ...(dinero ? [{ l: E2("Resolver y decidir el depósito", "Resolve and decide the deposit"), v: "action", icon: "card", onClick: () => { const x = usd(h.mesa!.monto); setConf({ titulo: E2(`¿A quién va el depósito de ${x}?`, `Where does the ${x} deposit go?`), cta: E2("Resolver", "Resolve"), peligro: true,
          sub: E2(`${x} están retenidos en la tarjeta del cliente. Elige y escribe la respuesta: la ven el cliente en su reserva y el local en su panel. Queda en la auditoría como dinero.`, `${x} is on hold on the customer's card. Choose and write the reply: the customer sees it on their booking and the venue in its dashboard. It stays in the audit log as money.`),
          elegir: { label: E2("EL DEPÓSITO", "THE DEPOSIT"), items: [{ k: "cliente", l: E2(`${x} vuelven al cliente`, `${x} goes back to the customer`) }, { k: "local", l: E2(`${x} se cobran para el local`, `${x} is charged for the venue`) }].filter((z) => !h.mesa!.a || z.k === h.mesa!.a) },
          plantillas: [E2("Revisamos tu noche: tu depósito vuelve a ti.", "We reviewed your night: your deposit goes back to you."), E2("Revisamos tu noche: el depósito es del local.", "We reviewed your night: the deposit is the venue's.")], ini: cp?.borrador, nota: "persona",
          hacer: (m, el) => decidirSop(k.id, m, null, null, cp?.id ?? null, el === "cliente" || el === "local" ? el : null, h.visto) }); } }] : []),
        ...copAct,
        { l: E2("Ver el cliente", "View the customer"), icon: "users", onClick: () => router.push(`/admin/usuarios/${h.uid}`) },
      ];
      else acts = [
        { l: E2("Resolver con un mensaje", "Resolve with a message"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2("Tu respuesta al cliente", "Your reply to the customer"), sub: E2("La ve en su cita; el negocio la ve en su panel. Queda en la auditoría.", "They see it on their appointment; the business sees it in its dashboard. It stays in the audit log."), cta: E2("Resolver", "Resolve"), plantillas: cp ? [cp.borrador, ...plant] : plant, ini: cp?.borrador, nota: "persona", hacer: (m) => decidirSop(k.id, m, null, null, cp?.id ?? null, null, h.visto) }) },
        ...copAct,
        ...(dinero && media && !ac && (h.tope ?? 0) > 0 ? [{ l: E2("Resolver y rebajar", "Resolve and take off"), v: "secondary", icon: "card", onClick: () => { const clave = uuid(); setConf({ titulo: E2(`Resolver y rebajar · cita ${h.num}`, `Resolve and take off · appointment ${h.num}`), cta: E2("Rebajar al cerrar", "Take off at closing"), peligro: true,
          sub: E2(`Hasta ${usd(h.tope ?? 0)} (el total de la cita). Hoy no se devuelve nada: se rebaja al cerrar, y si ya pagó más, la diferencia vuelve a su tarjeta.`, `Up to ${usd(h.tope ?? 0)} (the booking total). Nothing is refunded today: it comes off at closing, and if they already paid more, the difference goes back to their card.`),
          valor: { k: E2("REBAJA EN DÓLARES", "REDUCTION IN DOLLARS"), dinero: true, ini: (Math.min(h.amount ?? 0, h.tope ?? 0) / 100 || "").toString(), max: 8 }, plantillas: [E2("Revisamos la cita: te rebajamos esto del total al cerrar.", "We reviewed the booking: this comes off your total at closing."), ...(cp ? [cp.borrador] : [])], nota: "persona", hacer: (m, _e, v) => decidirSop(k.id, m, v, clave, cp?.id ?? null, null, h.visto) }); } }] : []),
        // 24 dic (S-88) · La visita de un plan que no se dio: el equipo pone la que la repone.
        ...(h.wants === "reponer" && h.visitaPlan ? [{ l: E2("Resolver y poner otra visita", "Resolve and set another visit"), v: "secondary", icon: "calendar", onClick: () => setConf({ titulo: E2(`Otra visita sin costo · ${h.num}`, `Another visit at no cost · ${h.num}`), cta: E2("Poner la visita", "Set the visit"),
          sub: E2("Queda puesta en la agenda del negocio una semana después de la que no se dio, sin costo. El cliente recibe la fecha y puede cambiar la hora. Queda en la auditoría.", "It is added to the business's schedule one week after the one that did not happen, at no cost. The customer gets the date and can change the time. It stays in the audit log."),
          plantillas: [E2("Revisamos tu visita: te ponemos otra sin costo. Te llega la fecha y puedes cambiar la hora.", "We reviewed your visit: we're setting another one at no cost. You'll get the date and can change the time.")], nota: "persona", hacer: (m) => reponerSop(k.id, m, h.visto) }) }] : []),
        // HGR-3 · Y la que sí se dio y quedó mal: una visita sin cargo, fuera del plan.
        ...(h.garantiaPlan ? [{ l: E2("Resolver y poner una visita sin cargo", "Resolve and set a free visit"), v: "secondary", icon: "calendar", onClick: () => setConf({ titulo: E2(`Visita sin cargo · ${h.num}`, `Free visit · ${h.num}`), cta: E2("Poner la visita", "Set the visit"),
          sub: E2("Queda en la agenda del negocio una semana después de la que se hizo, a la misma hora (si no se puede, la siguiente), sin cargo. El plan y sus cobros no cambian. El cliente recibe la fecha y puede cambiar el día. Queda en la auditoría.", "It is added to the business's schedule one week after the one that was done, at the same time (or the week after), at no charge. The plan and its charges do not change. The customer gets the date and can change the day. It stays in the audit log."),
          plantillas: [E2("Revisamos tu visita: vuelven sin cargo. Te llega la fecha y puedes cambiar el día.", "We reviewed your visit: they are coming back at no charge. You'll get the date and can change the day.")], nota: "persona", hacer: (m) => reponerSop(k.id, m, h.visto) }) }] : []),
        // 31 dic · Le da la razón y no había nada pagado en la app (o es la visita de un plan): se cancela sin mover dinero.
        ...(noAt && !(h.pago > 0) && (!h.banco || dinero) ? [{ l: nadie ? E2("Cancelar la visita", "Cancel visit") : E2("Cancelar la cita", "Cancel booking"), v: "secondary", icon: "close", onClick: () => setConf({ titulo: nadie ? E2(`Cancelar la visita ${h.num}`, `Cancel visit ${h.num}`) : E2(`Cancelar la cita ${h.num}`, `Cancel appointment ${h.num}`), cta: nadie ? E2("Cancelar la visita", "Cancel visit") : E2("Cancelar la cita", "Cancel booking"), peligro: true,
          sub: nadie && h.dePlan ? E2("Es de un plan: se cancela y se pone otra sin costo. Queda en la auditoría.", "It belongs to a plan: it is cancelled and another one is set at no cost. It stays in the audit log.") : h.banco ? E2("Se cancela. El dinero lo decide el banco: de aquí no sale nada ahora. Queda en la auditoría.", "It is cancelled. The bank decides on the money: nothing goes out from here now. It stays in the audit log.") : E2("No hay nada pagado en la app: se cancela y no se mueve dinero. Queda en la auditoría.", "Nothing was paid in the app: it is cancelled and no money moves. It stays in the audit log."),
          plantillas: [nadie ? E2("Tienes razón: no llegó nadie. Cancelamos la visita.", "You are right: nobody came. We are cancelling the visit.") : E2("Tienes razón: no te atendieron. Cancelamos la cita.", "You are right: they did not see you. We are cancelling the booking.")], nota: "persona", hacer: (m) => decidirSop(k.id, m, null, null, cp?.id ?? null, "cancelar", h.visto) }) }] : []),
        ...(dinero && h.pago > 0 && noAt ? [{ l: E2("Cancelar la cita y devolver", "Cancel booking and refund"), v: "secondary", icon: "card", onClick: () => { const clave = uuid(); setConf({ titulo: E2(`Cancelar y devolver · cita ${h.num}`, `Cancel and refund · appointment ${h.num}`), cta: E2("Cancelar y devolver", "Cancel and refund"), peligro: true,
          sub: E2(`La cita se cancela y vuelve todo lo pagado (${usd(h.pago)}) a su tarjeta en 3 a 5 días hábiles.`, `The booking is cancelled and everything paid (${usd(h.pago)}) goes back to their card in 3 to 5 business days.`),
          valor: { k: E2("MONTO EN DÓLARES", "AMOUNT IN DOLLARS"), dinero: true, ini: (h.pago / 100).toFixed(2), max: 8 }, plantillas: [E2("Tienes razón: cancelamos la cita y te devolvemos lo pagado.", "You are right: we are cancelling the booking and refunding what you paid.")], nota: "persona", hacer: (m, _e, v) => decidirSop(k.id, m, v, clave, cp?.id ?? null, null, h.visto) }); } }] : []),
        // 23 dic · Boletos: el servidor dice qué se puede devolver (cobro repetido, normal o cortesía), quién lo paga y qué pasa con el boleto; la hoja lo enseña antes de confirmar.
        ...(dinero && h.k === "tickets" && k.devBoletos?.opciones.length ? [{ l: E2("Resolver y devolver", "Resolve and refund"), v: "secondary", icon: "card", onClick: () => { const clave = uuid(), D = k.devBoletos!.opciones; setConf({ ...hojaDevolverBoletos(E2, D, h.num, cp ? [cp.borrador] : []), nota: "persona",
          hacer: (m, e, v) => { const o = D.find((x) => x.k === e); return decidirSop(k.id, m, e === "cortesia" ? v : null, clave, cp?.id ?? null, null, h.visto, o ? { modo: o.k, huella: o.huella } : null); } }); } }] : []),
        ...(dinero && h.k !== "tickets" && h.pago > 0 && !media && !noAt && !abierta ? [{ l: E2("Resolver y devolver", "Resolve and refund"), v: "secondary", icon: "card", onClick: () => { const clave = uuid(); setConf({ titulo: h.k === "market_order" ? E2(`Resolver y devolver · pedido #${h.num}`, `Resolve and refund · order #${h.num}`) : E2(`Resolver y devolver · cita ${h.num}`, `Resolve and refund · appointment ${h.num}`), cta: E2("Resolver y devolver", "Resolve and refund"), peligro: true,
          sub: h.ya?.salido && !h.ya.sigue ? E2(`Por este caso ya hay una devolución de ${usd(h.ya.salido)}: resuélvelo con ese monto o sin monto. Si hace falta más, usa Transacciones.`, `This case already has a refund of ${usd(h.ya.salido)}: resolve it with that amount or without one. If more is needed, use Transactions.`) : h.ya?.salido ? E2(`Ya salieron ${usd(h.ya.salido)}. Escribe el total del caso. Hasta ${usd(h.ya.salido + h.pago)}: lo que ya salió más lo que queda de lo cobrado en la app en toda la cita. Lo que falta vuelve a su tarjeta en 3 a 5 días hábiles.`, `${usd(h.ya.salido)} already went out. Enter the total for the case. Up to ${usd(h.ya.salido + h.pago)}: what already went out plus what is left of what was charged in the app across the whole booking. The rest goes back to their card in 3 to 5 business days.`) : h.k === "appointment" ? E2(`Hasta ${usd(h.pago)}: lo que queda de lo cobrado en la app en toda la cita. Vuelve a su tarjeta en 3 a 5 días hábiles; si hubo varios cobros, se reparte entre ellos, y la comisión baja en proporción.`, `Up to ${usd(h.pago)}: what is left of what was charged in the app across the whole booking. It goes back to their card in 3 to 5 business days; if there were several charges, it is split among them, and the commission goes down proportionally.`) : h.k === "market_order" ? E2(`Hasta ${usd(h.pago)} (lo cobrado en la app). Vuelve a su tarjeta en 3 a 5 días hábiles; la comisión baja en proporción.${h.otros > 0 ? ` Este pedido tiene más de un cobro: los otros ${usd(h.otros)} se devuelven desde Transacciones.` : ""}`, `Up to ${usd(h.pago)} (what was charged in the app). It goes back to their card in 3 to 5 business days; the commission goes down proportionally.${h.otros > 0 ? ` This order has more than one charge: the other ${usd(h.otros)} is refunded from Transactions.` : ""}`) : E2(`Hasta ${usd(h.pago)} (${h.mes ? "lo cobrado por ese mes de su plan" : "el depósito pagado en la app"}). Vuelve a su tarjeta en 3 a 5 días hábiles; la comisión baja en proporción.`, `Up to ${usd(h.pago)} (${h.mes ? "what was charged for that month of their plan" : "the deposit paid in the app"}). It goes back to their card in 3 to 5 business days; the commission goes down proportionally.`),
          valor: { k: E2("MONTO EN DÓLARES", "AMOUNT IN DOLLARS"), dinero: true, ini: (totalCaso / 100).toFixed(2), max: 8 }, plantillas: cp ? [cp.borrador, ...plant] : plant, nota: "persona", hacer: (m, _e, v) => decidirSop(k.id, m, v, clave, cp?.id ?? null, null, h.visto) }); } }] : []),
        { l: E2("Ver el cliente", "View the customer"), icon: "users", onClick: () => router.push(`/admin/usuarios/${h.uid}`) },
        // 4eg · «Cuidado de niños»: los datos del niño solo con motivo, y quedan en la auditoría.
        ...(k.queue === "cuidado" ? [{ l: E2("Ver los datos del niño", "View the child's details"), icon: "shield", onClick: () => setConf({ titulo: E2("¿Para qué necesitas ver los datos del niño?", "Why do you need to see the child's details?"), sub: E2("Solo Soporte o Admin. Queda en la auditoría con tu motivo; se muestran solo en esta pantalla.", "Support or Admin only. It stays in the audit log with your reason; they're shown only on this screen."), cta: E2("Ver los datos", "View the details"),
          plantillas: [E2("Para hablar con el lugar sobre lo que pasó con este niño.", "To talk with the place about what happened with this child."), E2("Para pasar el caso a las autoridades (ChildLine).", "To refer the case to the authorities (ChildLine).")], nota: "interna", hacer: (m) => verNinoCaso(k.id, m) }) }] : []),
      ];
    }
    if (k.queue === "sop" && "ayuda" in k && k.ayuda && k.ayuda.k === "order") {
      // Ayuda con un pedido: qué pasó, qué platos, qué quiere, su nota, la respuesta del negocio y el pedido.
      const h = k.ayuda, MOT: Record<string, string> = { falta: E2("Falta algo", "Something missing"), equivocado: E2("Llegó algo equivocado", "Wrong item"), frio: E2("Llegó frío o mal preparado", "Arrived cold or poorly made"), danado: E2("Llegó dañado o derramado", "Arrived damaged or spilled"), tarde: E2("Llegó tarde", "Arrived late"), nollego: E2("No le llegó", "Never arrived"), nolisto: E2("No estaba listo", "It was not ready"), pago: E2("Problema con el pago", "Payment issue"), otro: E2("Otro problema", "Other issue") };
      const Q: Record<string, string> = { reponer: E2("Que se lo repongan", "Wants it replaced"), devolver: E2("Que le devuelvan lo de esos platos", "Wants a refund for those items"), avisar: E2("Solo quiere que lo sepan", "Just wants them to know") };
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("SOLICITUD", "REQUEST"), v: h.number }, { k: E2("PEDIDO", "ORDER"), v: `#${h.num} · $${((h.total ?? 0) / 100).toFixed(2)}` }, { k: E2("CLIENTE", "CUSTOMER"), v: h.quien }, { k: E2("QUÉ PASÓ", "WHAT HAPPENED"), v: MOT[h.reason ?? ""] ?? h.reason ?? "" },
        ...(h.items.length ? [{ k: E2("PLATOS", "ITEMS"), v: h.items.map((x) => `${x.q} × ${x.n}`).join(" · ") }] : []), { k: E2("QUÉ QUIERE", "WHAT THEY WANT"), v: h.wants === "devolver" && !h.items.length ? E2("Que le devuelvan el dinero del pedido", "Wants a refund of the order") : Q[h.wants] ?? h.wants }] });
      cuerpoB.push(...reabrirAyuda(h));
      if (h.body) cuerpoB.push({ type: "note", tone: "ink", icon: "quote", t: E2(`SU NOTA · «${h.body}»`, `THEIR NOTE · “${h.body}”`) });
      if (h.fotos.length) cuerpoB.push({ type: "photos", k: E2("SU FOTO", "THEIR PHOTO"), cols: 4, items: h.fotos.map((u) => ({ bg: `url(${u})`, key: u, onClick: () => window.open(u, "_blank", "noopener") })) }); // P-2b · solo un encargo la trae
      if (h.deOtro && h.status !== "resolved") cuerpoB.push({ type: "note", tone: "info", icon: "store", t: E2("El negocio cambió de dueño después de esta venta: la resuelve el equipo. No se repone; si toca, se devuelve.", "The business changed owners after this sale: the team resolves it. It is not replaced; if it applies, it is refunded.") });
      if (!h.tapada && !(h.deOtro && !h.reply)) cuerpoB.push(h.reply ? { type: "note", tone: "info", icon: "chat", t: `${E2("RESPUESTA DEL NEGOCIO", "BUSINESS REPLY")} · «${h.reply}»${h.escalated_by === "user" ? E2(" · el cliente pidió que lo revisemos", " · the customer asked us to review it") : ""}` } : { type: "note", tone: "warn", icon: "clock", t: E2(`El negocio no respondió en ${horasTxt(h.plazoH, true)}.`, `The business didn't reply within ${horasTxt(h.plazoH, false)}.`) });
      if (h.banco) cuerpoB.push({ type: "note", tone: "warn", icon: "warning", t: h.banco === "disputa" ? E2("El banco tiene una disputa de este cobro: no se devuelve nada hasta que la cierre. Está en Colas › Disputas con el banco.", "The bank has a dispute on this charge: nothing is refunded until it closes. It is in Queues › Bank disputes.") : h.pago > 0 ? E2("El banco ya devolvió una parte de este cobro: aquí solo queda el resto.", "The bank already returned part of this charge: only the rest is left here.") : E2("El banco ya le devolvió este cobro a quien pagó: no queda nada por devolver.", "The bank already returned this charge to the payer: there is nothing left to refund.") }); // S-98
      if (h.retCamino) cuerpoB.push({ type: "note", tone: "warn", icon: "clock", t: E2(`Su pago está retenido ($${(h.retCamino / 100).toFixed(2)}) y el pedido sigue en camino: no hay nada cobrado que devolver. Lo cierra el negocio desde su panel con «No se pudo entregar» › «No pudimos llevarlo», y la retención se suelta entera.`, `Their payment is on hold ($${(h.retCamino / 100).toFixed(2)}) and the order is still on its way: there is no charge to refund. The business closes it from their panel with “Could not deliver” › “We could not deliver it”, and the whole hold is released.`) });
      cuerpoB.push(...copBloques);
      const plantP = [
        // P-2b · Un encargo no se repone para hoy: se devuelve o se acuerda.
        ...(h.deOtro ? [] : [h.encargo ? E2("Hablamos con el negocio: te va a escribir para acordar cómo lo arreglan.", "We talked to the business: they'll message you to agree on how to fix it.") : E2("Hablamos con el negocio: te reponen lo que faltó.", "We talked to the business: they'll replace what was missing.")]), E2("Hablamos con el negocio: te devuelven lo de esos platos en el local.", "We talked to the business: they'll refund those items at the store."), E2("Gracias por avisar. Se lo dijimos al negocio para que no vuelva a pasar.", "Thanks for letting us know. We told the business so it doesn't happen again.")];
      acts = [
        { l: E2("Resolver con un mensaje", "Resolve with a message"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2("Tu respuesta al cliente", "Your reply to the customer"), sub: E2("La ve en su pedido; el negocio la ve en su panel. Queda en la auditoría.", "They see it on their order; the business sees it in its dashboard. It stays in the audit log."), cta: E2("Resolver", "Resolve"),
          plantillas: cp ? [cp.borrador, ...plantP] : plantP, ini: cp?.borrador,
          nota: "persona", hacer: (m) => decidirSop(k.id, m, null, null, cp?.id ?? null, null, h.visto) }) },
        ...copAct,
        // 9n-4 · Reponer con un pedido nuevo de $0 (sigue el flujo del negocio y del Repartidor) y devolver a la tarjeta lo pagado en la app.
        ...(h.wants === "reponer" && !h.deOtro && ["falta", "equivocado", "frio", "danado", "nollego"].includes(h.reason ?? "") ? [{ l: E2("Resolver y reponer", "Resolve and replace"), v: "secondary", icon: "bag", onClick: () => setConf({ titulo: E2(`Resolver y reponer · pedido #${h.num}`, `Resolve and replace · order #${h.num}`), cta: E2("Resolver y reponer", "Resolve and replace"),
          sub: E2("Un pedido nuevo de $0 con esos platos (o todo el pedido si no le llegó), a la misma dirección. Entra aceptado a la cocina del negocio y, si es delivery, al Repartidor. Queda en la auditoría.", "A new $0 order with those items (or the whole order if it never arrived), to the same address. It goes straight to the business's kitchen as accepted and, if it's delivery, to the Driver app. It stays in the audit log."),
          plantillas: [E2("Hablamos con el negocio: te reponen lo que faltó sin costo. Lo ves como un pedido nuevo de $0.", "We talked to the business: they'll replace what was missing at no cost. You'll see it as a new $0 order."), E2("Lo sentimos. Te reponemos tu pedido sin costo: ya lo están preparando.", "We're sorry. We're replacing your order at no cost: they're already preparing it.")], nota: "persona", hacer: (m) => reponerSop(k.id, m, h.visto) }) }] : []),
        ...("puedeDinero" in k && k.puedeDinero && h.pago > 0 ? [{ l: E2("Resolver y devolver", "Resolve and refund"), v: "secondary", icon: "card", onClick: () => { const clave = uuid(); setConf({ titulo: E2(`Resolver y devolver · pedido #${h.num}`, `Resolve and refund · order #${h.num}`), cta: E2("Resolver y devolver", "Resolve and refund"), peligro: true,
          sub: E2(`Hasta $${(h.pago / 100).toFixed(2)} (lo cobrado en la app). Vuelve a su tarjeta en 3 a 5 días hábiles; la comisión baja en proporción.`, `Up to $${(h.pago / 100).toFixed(2)} (what was charged in the app). It goes back to their card in 3 to 5 business days; the commission goes down proportionally.`),
          valor: { k: E2("MONTO EN DÓLARES", "AMOUNT IN DOLLARS"), dinero: true, ini: (h.pago / 100).toFixed(2), max: 8 }, plantillas: [h.items.length ? E2("Revisamos tu pedido: tienes razón. Te devolvemos lo de esos platos a tu tarjeta.", "We reviewed your order: you're right. We're refunding those items to your card.") : E2("Revisamos tu pedido: tienes razón. Te devolvemos el dinero a tu tarjeta.", "We reviewed your order: you're right. We're refunding your card."), ...plantP], nota: "persona", hacer: (m, _e, v) => decidirSop(k.id, m, v, clave, cp?.id ?? null, null, h.visto) }); } }] : []),
        { l: E2("Ver el cliente", "View the customer"), icon: "users", onClick: () => router.push(`/admin/usuarios/${h.uid}`) },
      ];
    }
    // 30 nov (0258 · segunda revisión de Fable, I1) · Su propia ayuda (la pidió su cuenta o una que se juntó con la suya): sin botones y con el candado.
    if ("ayuda" in k && k.ayuda && "suya" in k && k.suya) {
      cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Esta ayuda es tuya (de tu cuenta o de una que se juntó con la tuya): la resuelve otra persona del equipo.", "This help request is yours (from your account or one merged with yours): another team member resolves it.") });
      acts = [];
    }
    if (k.queue === "rep" && "resena" in k) {
      // Reportes de contenido · reseña (adm-data · rep): la cita, quién reportó, cuántos y hace cuánto; sigue visible mientras se decide.
      const r = k.resena, reps = k.reportesR ?? [], hace = (iso: string) => { const h = (ahora - new Date(iso).getTime()) / 3_600_000; return h < 1 ? E2("menos de 1 h", "under 1 h") : h < 24 ? `${Math.floor(h)} h` : `${Math.floor(h / 24)} d`; };
      if (r) cuerpoB.push({ type: "note", tone: "ink", icon: "quote", t: `${E2("RESEÑA", "REVIEW")} · ${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)} · ${r.autor} · «${r.body}»${r.reply ? E2(` — Respuesta del negocio: «${r.reply}»`, ` — Business reply: “${r.reply}”`) : ""}` });
      const r0 = reps[0];
      cuerpoB.push({ type: "kv", cols: 3, items: [
        { k: E2("REPORTADO POR", "REPORTED BY"), v: r0 ? (r0.by_system ? E2("To'Latino (automático)", "To'Latino (automatic)") : r0.by_business ? E2("El negocio", "The business") : r0.quien ?? E2("Un vecino", "A neighbor")) : "—" },
        { k: E2("REPORTES", "REPORTS"), v: String(reps.length) },
        { k: E2("HACE", "AGO"), v: r0 ? hace(r0.at) : "—" },
      ] });
      // 29 nov (0246) · El reporte que abre To'Latino solo (by_system: el «coi» de una fusión de cuentas): quién y por qué, sin el nombre de quien la aplicó.
      reps.forEach((x) => cuerpoB.push(x.by_system
        ? { type: "note", tone: "info", t: `${E2("To'Latino (automático)", "To'Latino (automatic)")} · ${MOTIVO_RESENA_L(E2)[x.reason] ?? E2("Otro motivo", "Other reason")} · ${E2("Fusión de cuentas: la reseña de la cuenta que se fusionó a un negocio de la cuenta que quedó (la misma persona).", "Account merge: the merged account's review of a business owned by the account that stayed (the same person).")}` }
        : { type: "note", tone: x.by_business ? "info" : "warn", t: `${x.by_business ? E2("El negocio pidió revisarla", "The business asked for a review") : MOTIVO_RESENA_L(E2)[x.reason] ?? E2("Otro motivo", "Other reason")}${x.note ? ` · «${x.note}»` : ""}` }));
      cuerpoB.push({ type: "note", tone: "info", icon: "shield", t: E2("Sigue visible mientras decides (regla de 48 h). Ocultar avisa al autor con el motivo.", "It stays visible while you decide (48 h rule). Hiding notifies the author with the reason.") });
      const oculta = r?.status !== "visible";
      acts = [
        { l: E2("Mantener", "Keep"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2("¿Por qué se queda?", "Why does it stay?"), plantillas: P.keep, nota: "interna", hacer: (m) => decidirRep(k.id, "mantener", m) }) },
        { l: E2("Ocultar", "Hide"), v: "danger", icon: "close", off: oculta, onClick: () => setConf({ titulo: E2("¿Por qué se oculta?", "Why is it hidden?"), plantillas: P.hide, peligro: true, nota: "persona", hacer: (m) => decidirRep(k.id, "ocultar", m) }) },
        { l: E2("Ocultar y sancionar", "Hide and sanction"), v: "danger", icon: "warning", off: oculta, onClick: () => setConf({ titulo: E2("¿Por qué se oculta?", "Why is it hidden?"), sub: E2("Además, una sanción al autor.", "Plus, a sanction for the author."), plantillas: P.hide, peligro: true,
          elegir: { label: E2("SANCIÓN", "SANCTION"), items: [{ k: "adv", l: E2("Advertencia", "Warning") }, { k: "mute7", l: E2("Silencio 7 días", "Mute 7 days") }, { k: "nopub", l: E2("Bloquear publicación 30 días", "Block posting 30 days") }, { k: "susp14", l: E2("Suspender 14 días", "Suspend 14 days") }] }, nota: "persona", hacer: (m, e) => decidirRep(k.id, "ocultar", m, e) }) },
      ];
    }
    if (k.queue === "plantones" && "plantones" in k && k.plantones) {
      // 4ie · Las visitas marcadas «No vino» en 30 días. Pausar quita las visitas de su página (modules_off.svc) hasta que se reanude.
      const p = k.plantones;
      cuerpoB.push({ type: "kv", cols: 3, items: [{ k: E2("«NO VINO» EN 30 DÍAS", "“NO-SHOW” IN 30 DAYS"), v: String(p.L.length), fg: "var(--tl-pro-ink)" }, { k: E2("VISITAS QUE PASARON", "PAST VISITS"), v: String(p.tot) }, { k: E2("VISITAS", "VISITS"), v: p.pausado ? E2("En pausa", "Paused") : E2("Activas", "Active") }] });
      cuerpoB.push({ type: "rows", k: E2("CADA UNA", "EACH ONE"), items: p.L.map((x) => ({ icon: "clock", t: `${x.num} · ${x.item ?? ""}`, s: `${(({ visita: E2("Visita", "Visit"), prueba: E2("Prueba de manejo", "Test drive"), lote: E2("Verlo en el lote", "See it on the lot"), cita: E2("Cita", "Appointment"), precal: E2("Precalificación", "Pre-qualification"), oferta: E2("Oferta", "Offer") }) as Record<string, string>)[x.que] ?? x.que} · ${E2(`para el ${x.dia}`, `for ${x.dia}`)} · ${x.quien} · ${E2("marcada", "marked")} ${horaAdmin(x.marcada, en)}` })) });
      if (k.puedeDecidir) acts = [
        ...(p.pausado ? [] : [{ l: E2("Pausar visitas", "Pause visits"), v: "danger", icon: "warning", onClick: () => setConf({ titulo: E2("¿Por qué se pausan las visitas?", "Why are visits paused?"), sub: E2("Sus visitas y pruebas de manejo salen de su página hasta que las reanudes desde Negocios 360°. El dueño ve el motivo en su panel. Lo ya confirmado sigue en pie.", "Their visits and test drives leave their page until you resume them from Business 360°. The owner sees the reason in their dashboard. Anything already confirmed still stands."), cta: E2("Pausar", "Pause"), peligro: true,
          plantillas: [E2("Marca «No vino» para que no lo califiquen.", "Marks “No-show” to avoid being rated."), E2("Los clientes dicen que sí fueron.", "Customers say they did go.")], previo: n ? previoVivas(n.id, E2, "pausar", k.queue === "grupo" || k.queue === "plantones" || k.queue === "fcancela" ? "svc" : "rsv") : undefined, nota: "persona", hacer: (m) => decidirNoche(k.id, true, m) }) }]),
        { l: E2("Revisado, sin cambios", "Reviewed, no changes"), v: "secondary", icon: "check", onClick: () => setConf({ titulo: E2("¿Qué encontraste?", "What did you find?"), sub: E2("El caso se cierra; si marca 3 «No vino» más en 30 días, se abre otro.", "The case closes; if they mark 3 more “No-show” in 30 days, a new one opens."), cta: E2("Cerrar el caso", "Close the case"),
          plantillas: [E2("De verdad no fueron: tiene sus mensajes.", "They really didn't come: they have the messages."), E2("Hablamos con el negocio y lo corrigió.", "We talked to the business and they fixed it.")], nota: "interna", hacer: (m) => decidirNoche(k.id, false, m) }) },
      ];
    }
    if (k.queue === "reclamo" && "reclamoDev" in k && k.reclamoDev) {
      // 1515 · Un negocio reclama una devolución al momento: los platos con su foto, lo que le costó y cuántas veces pasa.
      const r = k.reclamoDev, usd = (c: number) => `$${(c / 100).toFixed(2)}`;
      const Q: Record<string, string> = { no_llego: E2("No llegó", "Did not arrive"), falta_algo: E2("Le faltaba algo", "Something was missing"), tamano: E2("Tamaño equivocado", "Wrong size"), otro_plato: E2("Era otro", "It was a different one"), frio: E2("Frío o mal hecho", "Cold or badly made"), danado: E2("Llegó dañado", "Arrived damaged") };
      cuerpoB.push({ type: "kv", cols: 3, items: [{ k: E2("PEDIDO", "ORDER"), v: `#${r.num}` }, { k: E2("SE DEVOLVIÓ", "REFUNDED"), v: usd(r.monto) }, { k: E2("LE COSTÓ AL NEGOCIO", "COST THE BUSINESS"), v: usd(r.costo), fg: "var(--tl-pro-ink)" }] });
      cuerpoB.push({ type: "note", tone: "info", icon: "store", t: `${E2("El negocio dice", "The business says")}: «${r.motivo}»` });
      cuerpoB.push({ type: "rows", k: E2("LO QUE SE DEVOLVIÓ", "WHAT WAS REFUNDED"), items: r.platos.map((p) => ({ icon: "card", t: `${p.q} × ${en ? p.n.en || p.n.es : p.n.es}`, s: `${Q[p.que] ?? p.que}${p.monto !== null ? ` · ${usd(p.monto)}` : ""}${p.cual ? ` · «${p.cual}»` : ""}` })) });
      const F = r.platos.flatMap((p) => (p.foto ? [p.foto] : []));
      if (F.length) cuerpoB.push({ type: "photos", k: E2("LAS FOTOS", "THE PHOTOS"), cols: 4, items: F.map((u) => ({ bg: `url(${u})`, key: u, onClick: () => window.open(u, "_blank", "noopener") })) });
      cuerpoB.push({ type: "rows", k: E2("CUÁNTAS VECES", "HOW OFTEN"), items: [
        { icon: "users", t: E2("La persona", "The person"), s: E2(`${r.persona.momento} devoluciones al momento · ${r.persona.conEste} con este negocio · ${r.persona.reclamadas} reclamadas`, `${r.persona.momento} instant refunds · ${r.persona.conEste} with this business · ${r.persona.reclamadas} disputed`) },
        { icon: "store", t: E2("El negocio", "The business"), s: E2(`${r.negocio.reclamos} reclamos · ${r.negocio.ganados} a su favor`, `${r.negocio.reclamos} disputes · ${r.negocio.ganados} in its favor`) },
        { icon: "truck", t: E2("Quién lo llevó", "Who delivered it"), s: r.conDoorDash ? "DoorDash" : r.llevo ?? E2("Se recogió en el local, o lo llevó el negocio", "Picked up, or delivered by the business") }] });
      if (r.disputa) cuerpoB.push({ type: "note", tone: "warn", icon: "warning", t: E2("El banco tiene una disputa de este cobro: si al negocio se le repone algo, sale cuando la disputa cierre.", "The bank has a dispute on this charge: anything returned to the business goes out once the dispute closes.") });
      const dec = (salida: "business" | "tolatino" | "doordash", titulo: string, sub: string, plantillas: string[]) => () => setConf({ titulo, sub, cta: E2("Decidir y contestar", "Decide and reply"), plantillas, nota: "persona", hacer: (t) => decidirReclamoDev(k.id, salida, t) });
      const repone = E2(`Al negocio le vuelven ${usd(r.costo)}, lo que de verdad le costó.`, `The business gets ${usd(r.costo)} back, what it really cost.`);
      if (k.puedeDecidir && "dinero" in k && k.dinero) acts = [
        { l: E2("La pone To'Latino", "To'Latino covers it"), v: "action", icon: "check", onClick: dec("tolatino", E2("La pone To'Latino", "To'Latino covers it"), repone, [E2("Tienes razón: las fotos no muestran el problema.", "You are right: the photos do not show the problem.")]) },
        ...(r.conDoorDash ? [{ l: E2("Fue DoorDash", "It was DoorDash"), v: "secondary" as const, icon: "truck", onClick: dec("doordash", E2("Fue DoorDash", "It was DoorDash"), E2(`${repone} Queda anotado como gasto que se le pide a DoorDash.`, `${repone} It is recorded as an expense to claim from DoorDash.`), [E2("El pedido salió bien de tu local: el problema fue en la entrega.", "The order left your place in good shape: the problem was in the delivery.")]) }] : []),
        { l: E2("La paga el negocio", "The business pays"), v: "secondary", icon: "close", onClick: dec("business", E2("La paga el negocio", "The business pays"), E2("La devolución se queda como está. El negocio lee tu respuesta.", "The refund stays as it is. The business reads your answer."), [E2("Las fotos muestran que faltó lo que pidió.", "The photos show that what was ordered was missing.")]) },
      ];
    }
    if (k.queue === "salud" && "salud" in k && k.salud) {
      // 1516 · Un reporte de salud: la persona primero. El negocio no lo ve.
      const h = k.salud, QS = { alergia: E2("Una alergia", "An allergy"), malestar: E2("Le cayó mal", "It made them sick"), objeto: E2("Había algo en la comida", "There was something in the food") }[h.que];
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("QUÉ PASÓ", "WHAT HAPPENED"), v: QS, fg: "var(--tl-pro-ink)" }, { k: E2("PEDIDO", "ORDER"), v: `#${h.num}` }, { k: E2("PERSONA", "PERSON"), v: h.persona ?? "—" }, { k: E2("TELÉFONO", "PHONE"), v: h.telefono ?? "—" }] });
      if (h.texto) cuerpoB.push({ type: "note", tone: "warn", icon: "warning", t: `«${h.texto}»` });
      cuerpoB.push({ type: "rows", k: E2("LO QUE PIDIÓ", "WHAT THEY ORDERED"), items: h.platos.map((p) => ({ icon: "card", t: `${p.q} × ${en ? p.n.en || p.n.es : p.n.es}` })) });
      if (h.foto) cuerpoB.push({ type: "photos", k: E2("SU FOTO", "THEIR PHOTO"), cols: 4, items: [{ bg: `url(${h.foto})`, key: h.foto, onClick: () => window.open(h.foto!, "_blank", "noopener") }] });
      if (h.otros > 0) cuerpoB.push({ type: "note", tone: "warn", icon: "store", t: E2(`Este negocio tiene ${h.otros} reportes más de salud en 30 días.`, `This business has ${h.otros} more health reports in 30 days.`) });
      cuerpoB.push({ type: "note", tone: "info", icon: "lock", t: E2("El negocio no lo ve ni recibe aviso. Si tiene que saberlo, llámalo tú.", "The business does not see this or get a notice. If it must know, you call.") });
      if (k.puedeDecidir) acts = [{ l: E2("Contestar y cerrar", "Reply and close"), v: "action", icon: "chat", onClick: () => setConf({ titulo: E2("Contestarle a la persona", "Reply to the person"), sub: E2("Lee tu respuesta en su pedido. El caso se cierra.", "They read your answer in their order. The case closes."), cta: E2("Contestar y cerrar", "Reply and close"),
        plantillas: [E2("Gracias por contarnos. Hablamos contigo por teléfono y ya lo estamos viendo con el negocio.", "Thank you for telling us. We spoke by phone and are looking into it with the business.")], nota: "persona", hacer: (t) => contestarSaludCaso(k.id, t) }) }];
    }
    if (k.queue === "mano" && "mano" in k && k.mano) {
      // 1146 (IX) · Lo que escribió el negocio y con qué del catálogo coincide.
      const m = k.mano, C = { abogado: E2("Espera a un abogado", "Waiting on a lawyer"), permiso: E2("Pide un permiso", "Needs a permit"), licencia: E2("Pide una licencia", "Needs a license") }[m.control];
      const LE: Record<string, string> = { valid: E2("Verificada", "Verified"), review: E2("Por verificar", "To verify"), expired: E2("Vencida", "Expired"), not_found: E2("No se pudo verificar", "Could not verify"), revoked: E2("Retirada", "Withdrawn") };
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("LO QUE ESCRIBIÓ", "WHAT THEY TYPED"), v: m.en && m.en !== m.nombre ? `${m.nombre} · ${m.en}` : m.nombre }, { k: E2("COINCIDE CON", "MATCHES"), v: `${en ? m.con.en || m.con.es : m.con.es} · ${en ? m.sub.en || m.sub.es : m.sub.es}` },
        { k: E2("EN EL CATÁLOGO", "IN THE CATALOG"), v: C, fg: "var(--tl-pro-ink)" }, { k: E2("AHORA", "NOW"), v: m.quitado ? E2("El negocio lo quitó", "The business removed it") : m.oculto ? E2("Oculto hasta que se decida", "Hidden until decided") : E2("Publicado", "Published") }] });
      if (m.descr) cuerpoB.push({ type: "note", tone: "info", icon: "info", t: `${E2("Descripción", "Description")}: ${m.descr}` });
      if (m.motivo) cuerpoB.push({ type: "note", tone: "warn", icon: "law", t: en ? m.motivo.en || m.motivo.es : m.motivo.es });
      if (m.lics.length) cuerpoB.push({ type: "rows", k: E2("SUS LICENCIAS", "ITS LICENSES"), items: m.lics.map((l) => ({ icon: "law", t: l.t, s: LE[l.st] ?? l.st })) });
      else cuerpoB.push({ type: "note", tone: "info", icon: "law", t: E2("El negocio no ha subido ninguna licencia.", "The business has not uploaded any license.") });
      if (k.puedeDecidir) acts = [
        { l: m.oculto ? E2("Mostrar", "Show") : E2("Está bien", "It’s fine"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2(`Dejar salir «${m.nombre}»`, `Let “${m.nombre}” show`), sub: E2("Sale en su página si tiene precio y está visible. No se vuelve a preguntar por ese nombre en este negocio.", "It shows on its page if it has a price and is set to show. That name is not asked about again for this business."), cta: E2("Dejar salir", "Let it show"),
          plantillas: [E2("Es otra cosa: solo se parece en el nombre.", "It is something else: only the name is similar."), E2("Su licencia está verificada y lo cubre.", "Its license is verified and covers it.")], nota: "interna", hacer: (t) => decidirMano(k.id, true, t, m.visto) }) },
        { l: m.oculto ? E2("No se muestra", "Keep hidden") : E2("Ocultar", "Hide"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2(`No se muestra «${m.nombre}»`, `Keep “${m.nombre}” hidden`), sub: E2("Queda oculto con el motivo. El dueño recibe el aviso.", "It stays hidden with the reason. The owner is notified."), peligro: true,
          plantillas: [E2("Pide una licencia que el negocio no ha mostrado.", "It needs a license the business has not shown."), E2("Todavía no se puede ofrecer en To’Latino.", "It can’t be offered on To’Latino yet.")], nota: "persona", hacer: (t) => decidirMano(k.id, false, t, m.visto) }) },
      ];
    }
    if (k.queue === "vivienda" && "vivienda" in k && k.vivienda) {
      // 4ig · Vivienda justa: la propiedad que se declara para mayores de 62, o los textos que no se guardaron por una frase de la lista.
      const v = k.vivienda, usd = (c: number) => `$${(c / 100).toLocaleString("en-US")}`;
      const fecha = (t: string) => horaAdmin(t, en);
      if (v.tipo === "mayores" && v.propiedad) {
        const p = v.propiedad, EST: Record<string, string> = { available: E2("Disponible", "Available"), pending: E2("Apartada", "On hold"), rented: E2("Rentada", "Rented"), sold: E2("Vendida", "Sold"), hidden: E2("Oculta", "Hidden") };
        cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("PROPIEDAD", "PROPERTY"), v: p.name }, { k: E2("TIPO", "TYPE"), v: E2("Vivienda para mayores de 62", "Housing for people 62+") }, { k: E2("RENTA AL MES", "MONTHLY RENT"), v: p.rent != null ? usd(p.rent) : "—" },
          { k: E2("ESTADO", "STATUS"), v: p.oculta ? E2("Oculta", "Hidden") : EST[p.st] ?? p.st }, { k: E2("ZONA", "AREA"), v: p.zip ? E2(`Código postal ${p.zip}`, `ZIP code ${p.zip}`) : "—" }, { k: E2("DECLARACIÓN", "DECLARATION"), v: p.senior === "review" ? E2("Por revisar", "To review") : p.senior === "ok" ? E2("Confirmada", "Confirmed") : E2("No confirmada", "Not confirmed"), fg: "var(--tl-pro-ink)" }, ...(p.addr ? [{ k: E2("DIRECCIÓN", "ADDRESS"), v: p.addr }] : [])] });
        if (p.textos.length) cuerpoB.push({ type: "rows", k: E2("LO QUE DICE EL ANUNCIO", "WHAT THE LISTING SAYS"), items: p.textos.map((t) => ({ icon: "home", t })) });
        cuerpoB.push({ type: "note", tone: "info", t: E2("La ley de vivienda justa deja preferir a mayores de 62 solo si la vivienda cumple la excepción para mayores. Revisa la declaración con el dueño y el registro público; si no está en orden, no se confirma y la propiedad queda oculta con el motivo.", "Fair housing law allows preferring people 62+ only if the housing meets the senior exemption. Review the declaration with the owner and the public record; if it isn't in order, it isn't confirmed and the property stays hidden with the reason.") });
        if (k.puedeDecidir) acts = [
          { l: E2("Confirmar mayores", "Confirm senior"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2(`Confirmar vivienda para mayores · «${p.name}»`, `Confirm senior housing · “${p.name}”`), sub: E2("Sale como vivienda para mayores de 62. El dueño recibe el aviso.", "It shows as housing for people 62+. The owner is notified."), cta: E2("Confirmar", "Confirm"),
            plantillas: [E2("La declaración de vivienda para mayores está en orden.", "The senior housing declaration is in order."), E2("Es un edificio de vivienda para mayores registrado.", "It's a registered senior housing building.")], nota: "interna", hacer: (m) => decidirVivienda(k.id, "confirmar", m, p.rev) }) },
          { l: E2("No se confirma", "Not confirmed"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2(`No se confirma · «${p.name}»`, `Not confirmed · “${p.name}”`), sub: E2("La propiedad queda oculta con el motivo hasta que el dueño la corrija o la cambie de tipo. Recibe el aviso.", "The property stays hidden with the reason until the owner fixes it or changes its type. They're notified."), peligro: true,
            plantillas: [E2("No hay declaración de vivienda para mayores.", "There's no senior housing declaration."), E2("El edificio no cumple la excepción para mayores.", "The building doesn't meet the senior exemption.")], nota: "persona", hacer: (m) => decidirVivienda(k.id, "rechazar", m) }) },
        ];
      } else if (v.tipo === "frases") {
        cuerpoB.push({ type: "kv", cols: 3, items: [{ k: E2("FRENADAS EN 30 DÍAS", "BLOCKED IN 30 DAYS"), v: String(v.total), fg: "var(--tl-pro-ink)" }, { k: E2("SE PUBLICÓ", "PUBLISHED"), v: v.textos.length ? E2(`${v.textos.length} por revisar`, `${v.textos.length} to review`) : E2("Nada", "Nothing") }, { k: E2("ADVERTENCIAS VIGENTES", "ACTIVE WARNINGS"), v: String(v.advertencias) }] });
        // Br-2 · Lo ya publicado que el repaso marcó: se decide uno por uno, con el texto delante.
        if (v.textos.length) cuerpoB.push({ type: "rows", k: E2("PUBLICADO, POR REVISAR", "PUBLISHED, TO REVIEW"), items: v.textos.map((x) => ({ key: x.id, icon: "warning", t: `«${x.texto}»`, s: `${FUENTE_VJ(E2)[x.fuente]} · «${x.frase}» · ${x.excluye ? E2("prefiere o excluye", "prefers or excludes") : E2("dudoso", "doubtful")}`,
          acts: k.puedeDecidir ? [
            { l: E2("Quitar", "Remove"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2("¿Por qué se quita?", "Why is it removed?"), sub: E2("Deja de verse en su página. El negocio recibe el aviso con tu motivo y puede escribirlo de nuevo.", "It stops showing on their page. The business is notified with your reason and can write it again."), cta: E2("Quitar", "Remove"), peligro: true,
              plantillas: [E2("Prefiere o excluye a personas por quién son.", "It prefers or excludes people because of who they are."), E2("Dice a quién se renta en vez de cómo es la casa.", "It says who it is rented to instead of what the home is like.")], nota: "persona", hacer: (m) => decidirTextoVivienda(k.id, x.id, x.huella, "quitar", m) }) },
            { l: E2("Se queda", "It stays"), v: "secondary", icon: "check", onClick: () => setConf({ titulo: E2("¿Por qué se queda?", "Why does it stay?"), sub: E2("No vuelve a la cola mientras el negocio no lo cambie.", "It won't come back to the queue unless the business changes it."), cta: E2("Se queda", "It stays"),
              plantillas: [E2("Describe la vivienda, no a quien vive en ella.", "It describes the home, not who lives there."), E2("No prefiere ni excluye a nadie.", "It doesn't prefer or exclude anyone.")], nota: "interna", hacer: (m) => decidirTextoVivienda(k.id, x.id, x.huella, "queda", m) }) },
          ] : undefined })) });
        // Br-2 · Rechazos repetidos: números de 30 días desde la última vez que se cerró su caso; nunca quién era la persona.
        const z = v.senales; if (z && (z.dia || z.vencidas || z.noVino || z.republicadas)) cuerpoB.push({ type: "kv", cols: 3, items: [{ k: E2("LE PIDIERON VISITA", "VIEWINGS REQUESTED"), v: String(z.pedidas) }, { k: E2("«NO PUEDO ESE DÍA»", "“I CAN’T THAT DAY”"), v: String(z.dia) }, { k: E2("DEJÓ VENCER", "LEFT TO EXPIRE"), v: String(z.vencidas) }, { k: E2("MARCÓ «NO VINO»", "MARKED “NO-SHOW”"), v: String(z.noVino) },
          { k: E2("DIJO «YA SE RENTÓ» Y LA VOLVIÓ A PUBLICAR", "SAID “ALREADY RENTED” AND RELISTED"), v: String(z.republicadas) }] });
        // Br-2 · «Creo que me discriminaron»: cuántos y de qué propiedad; la persona y lo que escribió, en Soporte.
        if (v.reportes.length) cuerpoB.push({ type: "rows", k: E2("REPORTES DE DISCRIMINACIÓN", "DISCRIMINATION REPORTS"), items: v.reportes.map((x) => ({ key: x.num, icon: "shield", t: x.num, s: `${x.propiedad ? `${x.propiedad} · ` : ""}${fecha(x.at)}`, tag: x.abierto ? E2("ABIERTO", "OPEN") : E2("CERRADO", "CLOSED"), tone: x.abierto ? "warn" : "neutral", chev: true, onClick: () => router.push(`/admin/soporte?caso=${x.num}`) })) },
          { type: "note", tone: "warn", icon: "lock", t: E2("El negocio no sabe que lo reportaron. No se lo digas ni en el motivo de una advertencia.", "The business doesn’t know it was reported. Don’t tell them, not even in a warning’s reason.") });
        if (v.frenadas.length) cuerpoB.push({ type: "rows", k: v.total > v.frenadas.length ? E2(`LAS ÚLTIMAS ${v.frenadas.length}`, `THE LAST ${v.frenadas.length}`) : E2("CADA TEXTO FRENADO", "EACH BLOCKED TEXT"), items: v.frenadas.map((x) => ({ icon: "warning", t: `«${x.frase}»${x.propiedad ? ` · ${x.propiedad}` : ""}`, s: `${x.quien} · ${fecha(x.at)} · ${E2("no se guardó", "not saved")}` })) });
        if (v.frenadas.length) cuerpoB.push({ type: "note", tone: "info", t: E2("Nada de lo frenado se publicó: el panel le dijo qué frase quitar. Si es un error de buena fe, ciérralo como revisado; si insiste en preferir o excluir a alguien por quién vive, deja una advertencia.", "Nothing blocked was published: the dashboard told them which phrase to remove. If it's a good-faith mistake, close it as reviewed; if they keep trying to prefer or exclude people based on who lives there, leave a warning.") });
        if (k.puedeDecidir) acts = [
          { l: E2("Advertir al negocio", "Warn the business"), v: "danger", icon: "warning", onClick: () => setConf({ titulo: E2("¿Qué le dices al negocio?", "What do you tell the business?"), sub: E2("Queda una advertencia en el negocio y recibe el aviso con tu motivo.", "A warning stays on the business and they get the notice with your reason."), cta: E2("Advertir", "Warn"), peligro: true,
            plantillas: [E2("Intentó varias veces preferir o excluir a personas por quién vive.", "Tried several times to prefer or exclude people based on who lives there."), E2("Los anuncios no pueden decir a quién se renta por familia, origen o religión.", "Listings can't say who they rent to based on family, origin or religion.")], nota: "persona", hacer: (m) => decidirVivienda(k.id, "advertir", m) }) },
          { l: E2("Revisado, sin acción", "Reviewed, no action"), v: "secondary", icon: "check", onClick: () => setConf({ titulo: E2("¿Qué encontraste?", "What did you find?"), sub: E2("El caso se cierra; una frenada nueva abre otro.", "The case closes; a new blocked text opens another."), cta: E2("Cerrar el caso", "Close the case"),
            plantillas: [E2("Error de buena fe: lo corrigió y guardó sin la frase.", "Good-faith mistake: they fixed it and saved without the phrase."), E2("La frase no buscaba excluir a nadie.", "The phrase wasn't meant to exclude anyone.")], nota: "interna", hacer: (m) => decidirVivienda(k.id, "revisado", m) }) },
        ];
      }
    }
    if (k.queue === "grupo" && "grupos" in k && k.grupos) {
      // 4eg · Los grupos cancelados en 90 días (cada uno con su motivo y a cuántos se les devolvió todo). Pausar quita las inscripciones
      // de su página (modules_off.svc) hasta que se reanude desde Negocios 360°.
      const g = k.grupos;
      cuerpoB.push({ type: "kv", cols: 3, items: [{ k: E2("EN 90 DÍAS", "IN 90 DAYS"), v: String(g.L.length), fg: "var(--tl-pro-ink)" }, { k: E2("PERSONAS CON DEVOLUCIÓN", "PEOPLE REFUNDED"), v: String(g.L.reduce((a, x) => a + x.n, 0)) }, { k: E2("INSCRIPCIONES", "ENROLLMENTS"), v: g.pausado ? E2("En pausa", "Paused") : E2("Activas", "Active") }] });
      cuerpoB.push({ type: "rows", k: E2("CADA GRUPO", "EACH GROUP"), items: g.L.map((x) => ({ icon: "users", t: `${x.svc} · ${x.label}`, s: `${E2(`Empezaba el ${x.inicio} · ${x.n} inscrito${x.n === 1 ? "" : "s"} con devolución completa`, `Was starting ${x.inicio} · ${x.n} enrolled with a full refund`)}${x.motivo ? ` · «${x.motivo}»` : ""}` })) });
      if (k.puedeDecidir) acts = [
        ...(g.pausado ? [] : [{ l: E2("Pausar inscripciones", "Pause enrollments"), v: "danger", icon: "warning", onClick: () => setConf({ titulo: E2("¿Por qué se pausan las inscripciones?", "Why are enrollments paused?"), sub: E2("Sus servicios salen de su página hasta que los reanudes desde Negocios 360°. El dueño ve el motivo en su panel. Lo ya confirmado sigue en pie.", "Their services leave their page until you resume them from Business 360°. The owner sees the reason in their dashboard. Anything already confirmed still stands."), cta: E2("Pausar", "Pause"), peligro: true,
          plantillas: [E2("Cancela grupos seguidos: la gente se queda sin curso.", "Keeps cancelling groups: people are left without a course."), E2("Anuncia cursos que no da.", "Announces courses they don't run.")], previo: n ? previoVivas(n.id, E2, "pausar", k.queue === "grupo" || k.queue === "plantones" || k.queue === "fcancela" ? "svc" : "rsv") : undefined, nota: "persona", hacer: (m) => decidirNoche(k.id, true, m) }) }]),
        { l: E2("Revisado, sin cambios", "Reviewed, no changes"), v: "secondary", icon: "check", onClick: () => setConf({ titulo: E2("¿Qué encontraste?", "What did you find?"), sub: E2("El caso se cierra; si cancela 3 grupos más en 90 días, se abre otro.", "The case closes; if they cancel 3 more groups in 90 days, a new one opens."), cta: E2("Cerrar el caso", "Close the case"),
          plantillas: [E2("Cada grupo tiene una razón razonable (pocos alumnos, maestro enfermo).", "Each group has a reasonable cause (few students, sick teacher)."), E2("Hablamos con el lugar y lo corrigió.", "We talked to the place and they fixed it."), E2("A todos se les devolvió completo.", "Everyone got a full refund.")], nota: "interna", hacer: (m) => decidirNoche(k.id, false, m) }) },
      ];
    }
    if ((k.queue === "mesa" || k.queue === "noid") && "noche" in k && k.noche) {
      // 4ne · Noche: cada noche de los últimos 30 días que cuenta para esta cola, con lo que pasó y el depósito. Pausar quita
      // mesas y lista de la página del local (modules_off.rsv) hasta que se reanude desde Negocios 360°.
      const nc = k.noche, usd = (c: number) => `$${(c / 100).toFixed(2).replace(/\.00$/, "")}`;
      const QUE = (x: (typeof nc.L)[number]) => x.det === "noid" ? E2("No entró: sin identificación", "Not admitted: no ID") : x.ayuda === "mesa" ? E2("Ayuda: no respetaron la mesa", "Help: table not honored") : x.ayuda === "lista" ? E2("Ayuda: no respetaron la lista", "Help: list not honored") : E2("Canceló el local una mesa confirmada", "The venue cancelled a confirmed table");
      cuerpoB.push({ type: "kv", cols: 3, items: [{ k: E2("EN 30 NOCHES", "IN 30 NIGHTS"), v: String(nc.L.length), fg: "var(--tl-pro-ink)" }, { k: E2("DEPÓSITOS QUE SE QUEDARON", "DEPOSITS KEPT"), v: usd(nc.L.filter((x) => x.pago === "captured" || x.pago === "partially_refunded").filter((x) => x.st === "done").reduce((a, x) => a + x.dep - x.devuelto, 0)) }, { k: E2("MESAS Y LISTA", "TABLES AND LIST"), v: nc.pausado ? E2("En pausa", "Paused") : E2("Activas", "Active") }] });
      cuerpoB.push({ type: "rows", k: E2("CADA NOCHE", "EACH NIGHT"), items: nc.L.map((x) => ({ icon: "drink", t: `${x.num} · ${x.noche} · ${x.k === "lista" ? E2("lista", "list") : E2("mesa", "table")} ${E2("para", "for")} ${x.pax}`, s: `${x.quien} · ${QUE(x)}${x.motivo ? ` · «${x.motivo}»` : ""}${x.dep ? ` · ${E2("depósito", "deposit")} ${usd(x.dep)}${x.devuelto ? E2(` (devuelto ${usd(x.devuelto)})`, ` (refunded ${usd(x.devuelto)})`) : x.pago === "captured" && x.st === "done" ? E2(" se quedó", " kept") : ""}` : E2(" · sin depósito", " · no deposit")}` })) });
      if (k.puedeDecidir) acts = [
        ...(nc.pausado ? [] : [{ l: E2("Pausar mesas y lista", "Pause tables and list"), v: "danger", icon: "warning", onClick: () => setConf({ titulo: E2("¿Por qué se pausan mesas y lista?", "Why are tables and list paused?"), sub: E2("Salen de su página hasta que las reanudes desde Negocios 360°. El dueño ve el motivo en su panel. Lo ya confirmado sigue en pie.", "They leave their page until you resume them from Business 360°. The owner sees the reason in their dashboard. Anything already confirmed still stands."), cta: E2("Pausar", "Pause"), peligro: true,
          plantillas: k.queue === "mesa" ? [E2("Canceló mesas confirmadas varias noches.", "Cancelled confirmed tables on several nights."), E2("Los clientes dicen que no respetan la mesa ni la lista.", "Customers say they don't honor the table or the list.")] : [E2("Marca «sin identificación» para quedarse depósitos.", "Marks “no ID” to keep deposits."), E2("No responde a nuestras preguntas sobre la puerta.", "Doesn't answer our questions about the door.")], previo: n ? previoVivas(n.id, E2, "pausar", k.queue === "grupo" || k.queue === "plantones" || k.queue === "fcancela" ? "svc" : "rsv") : undefined, nota: "persona", hacer: (m) => decidirNoche(k.id, true, m) }) }]),
        { l: E2("Revisado, sin cambios", "Reviewed, no changes"), v: "secondary", icon: "check", onClick: () => setConf({ titulo: E2("¿Qué encontraste?", "What did you find?"), sub: E2("El caso se cierra; si vuelve a pasar 3 veces en 30 noches, se abre otro.", "The case closes; if it happens 3 more times in 30 nights, a new one opens."), cta: E2("Cerrar el caso", "Close the case"),
          plantillas: [E2("Cada caso tiene una explicación razonable.", "Each case has a reasonable explanation."), E2("Hablamos con el local y lo corrigió.", "We talked to the venue and they fixed it."), E2("Los depósitos ya se devolvieron.", "The deposits were already refunded.")], nota: "interna", hacer: (m) => decidirNoche(k.id, false, m) }) },
      ];
    }
    if (k.queue === "fcancela" && "fcancela" in k && k.fcancela) {
      // FI-1a · Fiestas: cada fiesta confirmada que canceló o a la que no llegó. Pausar quita «Pedir fecha» (modules_off.svc) hasta que se reanude desde Negocios 360°.
      const fc = k.fcancela, usd = (c: number) => `$${(c / 100).toFixed(2).replace(/\.00$/, "")}`;
      cuerpoB.push({ type: "kv", cols: 3, items: [{ k: E2("CANCELADAS", "CANCELLED"), v: String(fc.L.length), fg: "var(--tl-pro-ink)" }, { k: E2("EN LA LISTA", "IN THE LIST"), v: fc.baja ? E2("Sale más abajo", "Shows lower") : E2("En su lugar", "In its place") }, { k: E2("PEDIR FECHA", "REQUEST DATE"), v: fc.pausado ? E2("En pausa", "Paused") : E2("Activo", "Active") }] });
      cuerpoB.push({ type: "rows", k: E2("CADA FIESTA", "EACH PARTY"), items: fc.L.map((x) => ({ icon: "party", t: `${x.num} · ${x.dia} · ${x.k}`, s: `${x.quien} · ${x.cx === "no_llego" ? E2("No llegó", "Did not show up") : x.faltan > 0 ? E2(`Cancelada ${x.faltan} días antes`, `Cancelled ${x.faltan} days before`) : E2("Cancelada ese día", "Cancelled that day")}${x.motivo ? ` · «${x.motivo}»` : ""}${x.dep ? ` · ${E2("depósito", "deposit")} ${usd(x.dep)}${x.devuelto ? E2(` (devuelto ${usd(x.devuelto)})`, ` (refunded ${usd(x.devuelto)})`) : ""}` : E2(" · sin depósito", " · no deposit")}`, onClick: () => router.push(`/admin/usuarios/${x.uid}`) })) });
      if (k.puedeDecidir) acts = [
        ...(fc.pausado ? [] : [{ l: E2("Pausar «Pedir fecha»", "Pause “Request date”"), v: "danger", icon: "warning", onClick: () => setConf({ titulo: E2("¿Por qué se pausa?", "Why is it paused?"), sub: E2("Nadie le puede pedir fecha hasta que lo reanudes desde Negocios 360°. El dueño ve el motivo en su panel. Lo ya confirmado sigue en pie.", "Nobody can request a date until you resume it from Business 360°. The owner sees the reason in their dashboard. Anything already confirmed still stands."), cta: E2("Pausar", "Pause"), peligro: true,
          plantillas: [E2("Canceló varias fiestas ya confirmadas.", "Cancelled several confirmed parties."), E2("No llegó a una fiesta y no contesta.", "Did not show up to a party and does not answer.")], previo: n ? previoVivas(n.id, E2, "pausar", k.queue === "grupo" || k.queue === "plantones" || k.queue === "fcancela" ? "svc" : "rsv") : undefined, nota: "persona", hacer: (m) => decidirNoche(k.id, true, m) }) }]),
        { l: E2("Revisado, sin cambios", "Reviewed, no changes"), v: "secondary", icon: "check", onClick: () => setConf({ titulo: E2("¿Qué encontraste?", "What did you find?"), sub: E2("El caso se cierra; si vuelve a cancelar, se abre otro.", "The case closes; if it cancels again, a new one opens."), cta: E2("Cerrar el caso", "Close the case"),
          plantillas: [E2("Tuvo una razón seria y avisó a tiempo.", "Had a serious reason and gave notice."), E2("Ayudamos al cliente a encontrar otro.", "We helped the customer find someone else.")], nota: "interna", hacer: (m) => decidirNoche(k.id, false, m) }) },
      ];
    }
    if (k.queue === "renta" && "renta" in k) {
      // Una renta por decidir (4f-2; S-86): todos sus asuntos juntos, con lo que dijo cada uno; se decide uno a la vez, de $0 a lo pedido, y el caso se cierra cuando no queda ninguno.
      const r = k.renta;
      if (r) {
        const D = (f: string | null) => (f ? fechaEn(f, !en, null, { weekday: "short", day: "numeric", month: "short" }) : "—"), tope = r.dep || r.rent, H = (f: string | null) => (f ? ` · ${E2("lo dijo el", "said on")} ${horaLugar(f, en, r.tz)}` : "");
        const est = (st: string | null, calla: boolean | null, dec: number | null): string => st === "asked" ? E2("Espera al cliente", "Waiting on customer") : st === "disputed" ? (calla ? E2("No contestó", "No answer") : E2("Sin acuerdo", "No agreement")) : st === "waived" ? E2("No se cobra", "Not charged")
          : st === "failed" ? E2("No se pudo cobrar", "Could not be charged") : st === "accepted" ? E2(`Aprobado${dec != null ? `: ${usdC(dec)}` : ""}`, `Approved${dec != null ? `: ${usdC(dec)}` : ""}`) : st === "charged" ? E2("Cobrado", "Charged") : "—";
        const difP = r.dif > 0 && r.dif_dec == null, perdido = r.renta_st === "back" && r.dep > 0 && r.sin_dep && r.fijo == null;
        cuerpoB.push({ type: "kv", cols: 3, items: [
          { k: E2("RENTA", "RENTAL"), v: `#${r.numero} · ${en ? (r.n as { es: string; en?: string }).en || r.n.es : r.n.es}` }, { k: E2("CLIENTE", "CUSTOMER"), v: r.cliente }, { k: E2("POR DÍA", "PER DAY"), v: usdC(r.p) },
          { k: E2("DEPÓSITO", "DEPOSIT"), v: !r.dep ? E2("Sin depósito", "No deposit") : r.sin_dep ? E2(`${usdC(r.dep)} · ya no retenido`, `${usdC(r.dep)} · no longer held`) : usdC(r.dep) }, { k: E2("TOPE", "CAP"), v: usdC(tope) }, { k: E2("SE DEVOLVÍA", "WAS DUE"), v: D(r.due) },
          { k: E2("EL CLIENTE DICE", "CUSTOMER SAYS"), v: r.dicho ? `${E2("Que la devolvió el", "Returned on")} ${D(r.dicho)}${H(r.dicho_at)}` : E2("No ha dicho", "Has not said") }, { k: E2("EL NEGOCIO DICE", "BUSINESS SAYS"), v: [r.negado ? `${E2("Que no volvió", "Not returned")}${H(r.no_volvio_at)}` : "", r.recibida && r.recibio_at ? `${r.negado ? E2("Después, que la recibió el", "Later, received on") : E2("Que la recibió el", "Received on")} ${D(r.recibida)}${H(r.recibio_at)}` : ""].filter(Boolean).join(" · ") || E2("No contestó", "No answer") }, ...(r.dicho_mi != null ? [{ k: E2("MILLAS QUE ESCRIBIÓ", "MILES TYPED"), v: r.dicho_mi.toLocaleString("en-US") }] : []),
        ] });
        const asuntos: { k: string; v: string; fg?: string }[] = [];
        if (r.renta_st === "out" && r.revisa) asuntos.push({ k: E2("NO SE HA DEVUELTO", "NOT RETURNED"), v: E2("Decide qué día volvió, o que no volvió", "Decide which day it came back, or that it did not"), fg: "var(--tl-pro-ink)" });
        if (r.late_st) asuntos.push({ k: `${E2("DÍAS TARDE", "LATE DAYS")} · ${r.late_d}`, v: `${usdC(r.late_pide)} · ${est(r.late_st, r.late_calla, r.late)}`, fg: r.late_st === "disputed" ? "var(--tl-pro-ink)" : undefined });
        if (r.dif) asuntos.push({ k: E2("DIFERENCIA ENTRE LOS DOS DÍAS", "DIFFERENCE BETWEEN THE TWO DAYS"), v: `${usdC(r.dif)}${difP ? E2(" · por decidir", " · to decide") : ` · ${usdC(r.dif_dec ?? 0)}`}`, fg: difP ? "var(--tl-pro-ink)" : undefined });
        if (r.st) asuntos.push({ k: E2("DAÑO", "DAMAGE"), v: `${usdC(r.cents)} · ${est(r.st, r.dmg_calla, r.dmg_dec)}`, fg: r.st === "disputed" ? "var(--tl-pro-ink)" : undefined });
        if (perdido) asuntos.push({ k: E2("RETENCIÓN PERDIDA", "HOLD LOST"), v: E2("El depósito ya no está retenido: no se descontó nada", "The deposit is no longer held: nothing was deducted"), fg: "var(--tl-danger)" });
        if (asuntos.length) cuerpoB.push({ type: "kv", cols: 1, items: asuntos });
        if ("disputaBanco" in k && k.disputaBanco != null) cuerpoB.push({ type: "note", tone: "warn", icon: "card", t: `${E2(`Hay una disputa abierta en el banco por un cobro de esta renta (${usdC(k.disputaBanco)})`, `The bank has an open dispute on a charge of this rental (${usdC(k.disputaBanco)})`)}${r.late_st === "disputed" && r.late_calla && !r.revisa ? E2(": por eso la cuenta no se cobró sola", ": that is why the bill was not charged by itself") : ""}. ${E2("Mírala en Disputas antes de decidir.", "Check it in Disputes before deciding.")}` });
        if (r.dicho_foto) cuerpoB.push({ type: "photos", k: E2("FOTO DE LA DEVOLUCIÓN (LA MANDÓ EL CLIENTE)", "RETURN PHOTO (SENT BY THE CUSTOMER)"), cols: 3, items: [{ key: r.dicho_foto, bg: `url("${r.dicho_foto}")`, onClick: () => window.open(r.dicho_foto!, "_blank", "noopener") }] });
        if (r.foto) cuerpoB.push({ type: "photos", k: E2("FOTO DEL DAÑO (LA MANDÓ EL NEGOCIO)", "DAMAGE PHOTO (SENT BY THE BUSINESS)"), cols: 3, items: [{ key: r.foto, bg: `url("${r.foto}")`, onClick: () => window.open(r.foto!, "_blank", "noopener") }] });
        if (r.nota) cuerpoB.push({ type: "note", tone: "ink", icon: "bubble", t: `«${r.nota}»` });
        if (!k.puedeDinero) cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.") });
        // 30 nov (0258 · cuarta revisión de Fable, I2) · Su propia renta: el candado y sin botones (decidirRenta lo rechaza).
        const suyaR = "suya" in k && !!k.suya;
        if (suyaR) cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Esa renta es tuya (de tu cuenta o de una que se juntó con la tuya): el daño lo decide otra persona del equipo.", "That rental is yours (from your account or one merged with yours): another team member decides the damage.") });
        if (k.puedeDinero && !suyaR) {
          const L: typeof acts = [], MONTO = E2("CUÁNTO SE COBRA", "HOW MUCH IS CHARGED"), sub = E2("De $0 a lo pedido. Los dos ven la decisión; se cobra una vez, cuando no quede nada abierto.", "From $0 to what was asked. Both see the decision; it is charged once, when nothing is left open.");
          const uno = (asunto: "dano" | "tarde" | "dif", l: string, titulo: string, max: number, plantillas: string[]) => L.push({ l, v: L.length ? "secondary" : "action", icon: "dollar", onClick: () => setConf({ titulo, sub, cta: E2("Decidir", "Decide"), plantillas, valor: { k: MONTO, ini: textoDeCentavos(max), max: 12, hasta: max }, nota: "interna", hacer: (m, _e, v) => decidirRenta(k.id, { visto: r.visto, asunto, monto: v }, m) }) });
          if (r.renta_st === "out" && r.revisa) {
            // Los días que se pueden elegir: de la entrega a hoy (los últimos 21), y siempre el que dijo el cliente.
            const dias: string[] = []; for (let f = r.hoy; f >= (r.salio ?? r.pick) && dias.length < 21; f = new Date(new Date(`${f}T12:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10)) dias.push(f);
            if (r.dicho && !dias.includes(r.dicho)) dias.push(r.dicho);
            L.push({ l: E2("Cerrar esta renta", "Close this rental"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2("¿Qué día volvió y cuánto se cobra?", "Which day did it come back and how much is charged?"), sub: E2(`De $0 a ${usdC(tope)}. Se cierra la renta y los dos ven la decisión.`, `From $0 to ${usdC(tope)}. The rental closes and both see the decision.`), cta: E2("Cerrar la renta", "Close the rental"),
              elegir: { label: E2("QUÉ DÍA VOLVIÓ", "WHICH DAY IT CAME BACK"), ini: r.dicho ?? undefined, items: [{ k: "no", l: E2("No volvió", "It did not come back") }, ...dias.map((f) => ({ k: f, l: `${D(f)}${f === r.dicho ? E2(" · lo dice el cliente", " · the customer says so") : ""}` }))] },
              plantillas: [E2("La foto del cliente muestra que la dejó ese día.", "The customer's photo shows they left it that day."), E2("El negocio confirmó por teléfono.", "The business confirmed by phone."), E2("No hay prueba de que la haya devuelto.", "There is no proof it was returned.")], valor: { k: MONTO, ini: "0", max: 12, hasta: tope }, nota: "interna", hacer: (m, e, v) => decidirRenta(k.id, { visto: r.visto, asunto: "volvio", monto: v, dia: e === "no" ? null : e }, m) }) });
          }
          if (r.st === "disputed") uno("dano", E2("Decidir el daño", "Decide the damage"), E2("¿Cuánto se descuenta por el daño?", "How much is deducted for the damage?"), r.cents, [E2("La foto muestra el daño y coincide con la herramienta.", "The photo shows the damage and matches the tool."), E2("El cliente aceptó por teléfono.", "The customer agreed by phone."), E2("El daño parece desgaste normal.", "The damage looks like normal wear."), E2("La foto no muestra un daño claro.", "The photo doesn't show clear damage.")]);
          if (r.late_st === "disputed") uno("tarde", E2("Decidir los días tarde", "Decide the late days"), E2("¿Cuánto se cobra por los días tarde?", "How much is charged for the late days?"), r.late_pide, [E2("La fecha de devolver y la de la entrega están claras.", "The due date and the return date are clear."), E2("El cliente avisó antes al negocio.", "The customer told the business beforehand.")]);
          if (difP) uno("dif", E2("Decidir la diferencia", "Decide the difference"), E2("¿Cuánto se cobra por los días que no coinciden?", "How much is charged for the days that do not match?"), r.dif, [E2("La foto del cliente muestra que la dejó ese día.", "The customer's photo shows they left it that day."), E2("El negocio demostró qué día la recibió.", "The business proved which day they received it.")]);
          if (perdido && r.late_st !== "asked" && r.late_st !== "disputed" && !difP && r.st !== "asked" && r.st !== "disputed") L.push({ l: E2("Cerrar sin cobrar en la app", "Close without charging in the app"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2("¿Cómo queda?", "How does it end?"), sub: E2("La retención ya no está: no se cobra nada y se arregla en el local. Los dos lo ven.", "The hold is gone: nothing is charged and it is settled in person. Both see it."), cta: E2("Cerrar", "Close"),
            plantillas: [E2("El banco soltó la retención: se arregla en el local.", "The bank released the hold: it is settled in person.")], nota: "interna", hacer: (m) => decidirRenta(k.id, { visto: r.visto, asunto: "deposito" }, m) }) });
          acts = L;
        }
      }
    }
    if (k.queue === "disputa" && "disputa" in k) {
      // Disputas con el banco (diseño «disputa»): referencia, monto, negocio, cliente, plazo del banco y motivo; la evidencia
      // que ya tenemos; Responder con evidencia / Aceptar devolución.
      const dp = k.disputa, ev = k.evidencia, dias = dp?.due ? Math.ceil((new Date(dp.due).getTime() - Date.now()) / 86_400_000) : null;
      if (dp) {
        cuerpoB.push({ type: "kv", cols: 3, items: [
          { k: E2("REFERENCIA", "REFERENCE"), v: dp.num ? (ev?.cita ? E2(`Cita #${dp.num}`, `Appointment #${dp.num}`) : E2(`Pedido #${dp.num}`, `Order #${dp.num}`)) : dp.sid }, { k: E2("MONTO", "AMOUNT"), v: `$${(dp.amount / 100).toFixed(2)}` }, { k: E2("CLIENTE", "CUSTOMER"), v: dp.cliente ?? "—" },
          { k: E2("PLAZO DEL BANCO", "BANK DEADLINE"), v: dp.due ? `${new Date(dp.due).toLocaleDateString(en ? "en-US" : "es-US", { timeZone: "America/New_York", day: "numeric", month: "short", year: "numeric" })} · ${dias! > 0 ? E2(`${dias} días`, `${dias} days`) : E2("vence hoy", "due today")}` : "—", fg: dias != null && dias <= 3 ? "var(--tl-danger)" : "var(--tl-pro-ink)" },
          { k: E2("MOTIVO", "REASON"), v: dp.motivo }, { k: E2("ESTADO", "STATUS"), v: (({ needs_response: E2("Falta responder", "Needs response"), under_review: E2("El banco revisa", "Bank reviewing"), won: E2("Ganada", "Won"), lost: E2("Perdida", "Lost"), accepted: E2("Aceptada", "Accepted") }) as Record<string, string>)[dp.status] ?? dp.status },
        ] });
        if (dp.sim) cuerpoB.push({ type: "note", tone: "info", icon: "info", t: E2("Sandbox: disputa simulada. No hay banco; el resultado se simula desde Transacciones.", "Sandbox: simulated dispute. There's no bank; the outcome is simulated from Transactions.") });
        if (ev) cuerpoB.push({ type: "timeline", k: E2("EVIDENCIA QUE TENEMOS", "EVIDENCE WE HAVE"), items: ((en && ev.lineasEn) || ev.lineas).map((t) => ({ t })) });
        else cuerpoB.push({ type: "note", tone: "warn", icon: "warning", t: E2("No encontramos el pedido de este cobro: responde con lo que sepas o acepta.", "We couldn't find the order for this charge: respond with what you know or accept.") });
        // 9k · Los archivos para el banco: se arman al responder (recibo en PDF, conversación sin teléfonos, constancia de entrega) y se suben por la API de
        // archivos de Stripe en el mismo envío.
        const AR = "archivos" in k ? (k.archivos as { kind: string; bytes: number; enviado: boolean }[]) : [];
        cuerpoB.push({ type: "rows", k: E2("ARCHIVOS PARA EL BANCO", "FILES FOR THE BANK"), items: (["recibo", "conversacion", "entrega"] as const).map((x) => { const f = AR.find((a) => a.kind === x);
          return { key: x, icon: x === "recibo" ? "folder" : x === "conversacion" ? "chat" : "truck", t: ({ recibo: E2("Recibo en PDF", "PDF receipt"), conversacion: E2("Conversación con el cliente (PDF, sin teléfonos)", "Conversation with the customer (PDF, no phone numbers)"), entrega: ev?.cita ? E2("Constancia del servicio y línea de tiempo (PDF)", "Proof of service and timeline (PDF)") : E2("Constancia de entrega y línea de tiempo (PDF)", "Proof of delivery and timeline (PDF)") })[x],
            s: f ? `${Math.max(1, Math.round(f.bytes / 1024))} KB · ${f.enviado ? E2("enviado al banco", "sent to the bank") : E2("listo, sin enviar", "ready, not sent")}` : x === "conversacion" && ev?.sinChat ? E2("no se manda: puede llevar la dirección o el servicio", "not sent: it may include the address or the service") : E2("se arma al responder", "built when you respond"), tag: f?.enviado ? E2("ENVIADO", "SENT") : null, tone: "signal", chev: false, compact: true }; }) });
        if (!k.puedeDinero) cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Tu rol no decide sobre dinero.", "Your role doesn't decide on money.") });
        // 30 nov (0258 · cuarta revisión de Fable, I1) · La disputa de un cobro suyo: el candado y sin «Responder» ni «Aceptar» (decidirDisputa lo rechaza).
        const suyaD = "suya" in k && !!k.suya;
        if (suyaD) cuerpoB.push({ type: "note", tone: "warn", icon: "lock", t: E2("Esa disputa es de un cobro tuyo (de tu cuenta o de una que se juntó con la tuya): la decide otra persona del equipo.", "That dispute is about a charge of yours (from your account or one merged with yours): another team member decides it.") });
        if (dp.status === "needs_response" && k.puedeDinero && !suyaD) acts = [
          { l: E2("Responder con evidencia", "Respond with evidence"), v: "action", icon: "right", onClick: () => setConf({ titulo: E2("Resumen para el banco", "Summary for the bank"), sub: E2("Se envía junto con la evidencia de arriba. Escribe en inglés si puedes: lo lee el banco.", "It's sent with the evidence above. Write in English if you can: the bank reads it."), cta: E2("Enviar al banco", "Send to the bank"),
            plantillas: ev?.cita ? ["The customer booked this appointment from their verified account and the service was provided as shown in the timeline.", "The customer approved the price in the app before the work was done, at the time shown.", "We already refunded part of this appointment as shown; the rest of the service was provided."] : ["The customer placed this order from their verified account and it was delivered as shown in the timeline.", "The customer picked up the order in person; the business confirmed the pickup at the time shown.", "We already refunded part of this order as shown; the rest was delivered as ordered."],
            nota: "banco", hacer: (x) => decidirDisputa(k.id, "responder", x) }) },
          { l: E2("Aceptar devolución", "Accept refund"), v: "danger", icon: "dollar", onClick: () => setConf({ titulo: E2("¿Por qué se acepta?", "Why is it accepted?"), sub: E2("El dinero vuelve al cliente y la disputa se cierra. No se puede deshacer.", "The money goes back to the customer and the dispute closes. It can't be undone."), peligro: true, cta: E2("Aceptar devolución", "Accept refund"),
            plantillas: [ev?.cita ? E2("El negocio confirmó que el servicio no se dio.", "The business confirmed the service wasn't provided.") : E2("El negocio confirmó que el pedido no se entregó.", "The business confirmed the order wasn't delivered."), E2("No tenemos evidencia suficiente.", "We don't have enough evidence."), E2("Cobro duplicado confirmado.", "Duplicate charge confirmed.")], nota: "interna", hacer: (x) => decidirDisputa(k.id, "aceptar", x) }) },
        ];
      }
    }
    if (k.queue === "chat" && "dm" in k) {
      // 5c · Mensajes entre vecinos: se leen solo con el caso y un reporte abiertos (lib/admin-dm.ts). Ocultar avisa a quien lo escribió.
      const d = k.dm, MD: Record<string, string> = { acoso: E2("Acoso o amenazas", "Harassment or threats"), spam: E2("Spam o ventas", "Spam or sales"), priv: E2("Pide o comparte datos privados", "Asks for or shares private data"), otro: E2("Otra cosa", "Something else") };
      const hace = (iso: string) => { const h = (ahora - new Date(iso).getTime()) / 3_600_000; return h < 1 ? E2("menos de 1 h", "under 1 h") : h < 24 ? `${Math.floor(h)} h` : `${Math.floor(h / 24)} d`; };
      if (!d) cuerpoB.push({ type: "note", tone: "info", icon: "lock", t: E2("Este caso ya no tiene un reporte abierto: la conversación no se puede leer.", "This case no longer has an open report: the conversation can't be read.") });
      else {
        cuerpoB.push({ type: "kv", cols: 3, items: [{ k: E2("VECINOS", "NEIGHBORS"), v: `${d.a.nombre} · ${d.b.nombre}` }, { k: E2("REPORTES", "REPORTS"), v: `${d.reportes.length}${d.reportes[0] ? E2(` · hace ${hace(d.reportes[0].at)}`, ` · ${hace(d.reportes[0].at)} ago`) : ""}` }, { k: E2("ESTADO", "STATUS"), v: d.cerrada ? E2("Cerrada por un bloqueo", "Closed by a block") : E2("Abierta", "Open") }] });
        d.reportes.forEach((x) => cuerpoB.push({ type: "note", tone: "warn", t: `${E2(`Lo reportó ${x.quien ?? "un vecino"}`, `Reported by ${x.quien ?? "a neighbor"}`)} · ${MD[x.reason] ?? E2("Otra cosa", "Something else")}${x.note ? ` · «${x.note}»` : ""}` }));
        cuerpoB.push({ type: "note", tone: "info", icon: "lock", t: E2("Ves esta conversación porque hay un reporte abierto. Al cerrar el caso deja de verse aquí.", "You can see this conversation because there's an open report. When the case closes, it's no longer visible here.") });
        cuerpoB.push({ type: "group", k: E2(`CONVERSACIÓN · ${d.msjs.length} MENSAJES`, `CONVERSATION · ${d.msjs.length} MESSAGES`) });
        extra = <A.AdminList rows={d.msjs.map((m) => ({
          // 9t · La foto del mensaje (privada; verla queda en la auditoría). En revisión: la otra persona todavía no la ve.
          icon: m.foto ? undefined : "users", title: m.t || (m.fst === "removed" ? E2("Foto quitada", "Photo removed") : m.fst ? E2("Foto", "Photo") : ""),
          image: m.foto ?? undefined, onClick: m.foto ? () => window.open(m.foto!, "_blank", "noopener") : undefined,
          sub: `${m.quien} · ${E2(`hace ${hace(m.at)}`, `${hace(m.at)} ago`)}`, tag: m.oculto ? E2("OCULTO", "HIDDEN") : m.fst === "review" ? E2("FOTO EN REVISIÓN", "PHOTO IN REVIEW") : undefined, tone: m.oculto ? "danger" : m.fst === "review" ? "neutral" : undefined,
          actions: k.puedeDecidir && !m.oculto ? [{ label: E2("Ocultar", "Hide"), variant: "secondary", onClick: () => setConf({ titulo: E2("¿Por qué se oculta este mensaje?", "Why is this message hidden?"), sub: E2("Quien lo escribió ve el motivo. La conversación sigue.", "Its author sees the reason. The conversation continues."), plantillas: P.hide, peligro: true, nota: "persona", hacer: (x) => chatOcultarMensaje(k.id, m.id, x) }) }] : undefined,
        }))} />;
      }
      acts = [
        { l: E2("Todo bien", "All good"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2("¿Por qué está bien?", "Why is it fine?"), plantillas: P.keep, nota: "interna", hacer: (x) => decidirChat(k.id, "mantener", x) }) },
        { l: E2("Resuelto", "Resolved"), v: "ghost", icon: "shield", onClick: () => setConf({ titulo: E2("¿Qué se hizo?", "What was done?"), plantillas: [E2("Se ocultaron los mensajes que no cumplían las reglas.", "Messages that broke the rules were hidden."), E2("Se sancionó a la cuenta desde Usuarios.", "The account was sanctioned from Users."), E2("La persona ya bloqueó a quien le escribía.", "The person already blocked whoever was writing to them.")], nota: "interna", hacer: (x) => decidirChat(k.id, "resuelto", x) }) },
        ...(d ? [{ l: E2(`Ver a ${d.a.nombre.split(" ")[0]}`, `View ${d.a.nombre.split(" ")[0]}`), v: "ghost", icon: "users", onClick: () => router.push(`/admin/usuarios/${d.a.id}?tab=comunidad`) }, { l: E2(`Ver a ${d.b.nombre.split(" ")[0]}`, `View ${d.b.nombre.split(" ")[0]}`), v: "ghost", icon: "users", onClick: () => router.push(`/admin/usuarios/${d.b.id}?tab=comunidad`) }] : []),
      ];
    }
    if (k.queue === "chat" && "chat" in k) {
      // Mensajes reportados (2p): el hilo se lee solo con el caso abierto. Ocultar un mensaje avisa a quien lo escribió.
      const t = k.chat, reps = k.reportesC ?? [], MC: Record<string, string> = { spam: E2("Spam o publicidad", "Spam or advertising"), off: E2("Ofensivo o amenaza", "Offensive or threatening"), pii: E2("Pide datos o dinero", "Asks for data or money"), otro: E2("Otra cosa", "Something else"), compa: E2("Una respuesta de El Compa", "An El Compa reply") };
      // 7f · Si El Compa contestó aquí (respuestas automáticas Pro del negocio): sus mensajes van marcados y se puede apagar en esta conversación
      // (o en todo el negocio, desde Negocios 360° › El Compa).
      const conCompa = !!t?.msjs.some((m) => m.compa);
      const hace = (iso: string) => { const h = (ahora - new Date(iso).getTime()) / 3_600_000; return h < 1 ? E2("menos de 1 h", "under 1 h") : h < 24 ? `${Math.floor(h)} h` : `${Math.floor(h / 24)} d`; };
      cuerpoB.push({ type: "kv", cols: 3, items: [
        { k: E2("VECINO", "NEIGHBOR"), v: t?.vecino ?? "—" }, { k: E2("CONTEXTO", "CONTEXT"), v: (en ? t?.ctx?.en : t?.ctx?.es) ?? E2("Consulta general", "General inquiry") }, { k: E2("REPORTES", "REPORTS"), v: `${reps.length}${reps[0] ? E2(` · hace ${hace(reps[0].at)}`, ` · ${hace(reps[0].at)} ago`) : ""}` },
      ] });
      reps.forEach((x) => cuerpoB.push({ type: "note", tone: x.by_business ? "info" : "warn", t: `${x.by_business ? E2("Lo reportó el negocio", "Reported by the business") : E2(`Lo reportó ${x.quien ?? "el vecino"}`, `Reported by ${x.quien ?? "the neighbor"}`)} · ${MC[x.reason] ?? E2("Otra cosa", "Something else")}${x.note ? ` · «${x.note}»` : ""}` }));
      cuerpoB.push({ type: "note", tone: "info", icon: "lock", t: E2("Ves esta conversación porque hay un reporte abierto. Al cerrar el caso deja de verse aquí.", "You can see this conversation because there's an open report. When the case closes, it's no longer visible here.") });
      if (t?.bloqueado) cuerpoB.push({ type: "note", tone: "ink", icon: "ban", t: E2("El negocio ya bloqueó a este vecino.", "The business already blocked this neighbor.") });
      if (conCompa) cuerpoB.push({ type: "note", tone: t?.compa_off ? "ink" : "info", icon: "help", t: t?.compa_off ? E2(`El Compa está apagado en esta conversación: ${t.compa_off}.`, `El Compa is off in this conversation: ${t.compa_off}.`) : E2("En esta conversación contestó El Compa (respuestas automáticas del negocio, marcadas abajo como «El Compa · IA»). Si una respuesta no está bien, apágalo aquí o en todo el negocio.", "El Compa replied in this conversation (the business's automatic replies, marked below as “El Compa · AI”). If a reply isn't right, turn it off here or for the whole business.") });
      cuerpoB.push({ type: "group", k: E2(`CONVERSACIÓN · ${t?.msjs.length ?? 0} MENSAJES`, `CONVERSATION · ${t?.msjs.length ?? 0} MESSAGES`) });
      extra = t ? <A.AdminList rows={t.msjs.map((m) => ({
        icon: m.foto ? undefined : m.de === "user" ? "users" : m.de === "business" ? "store" : "info", title: m.de === "system" ? m.t.split(" · ")[0] : m.t || (m.fst === "removed" ? E2("Foto quitada", "Photo removed") : m.fst ? E2("Foto", "Photo") : ""),
        // 9t · La foto del mensaje (privada; verla queda en la auditoría). En revisión: la otra parte todavía no la ve.
        image: m.foto ?? undefined, onClick: m.foto ? () => window.open(m.foto!, "_blank", "noopener") : undefined,
        sub: `${m.de === "user" ? t.vecino : m.de === "business" ? `${n?.name ?? E2("Negocio", "Business")}${m.quien ? ` · ${m.quien}` : ""}` : m.de === "auto" ? (m.compa ? E2("El Compa · IA (respuesta automática del negocio)", "El Compa · AI (business's automatic reply)") : E2("Respuesta automática", "Automatic reply")) : E2("Aviso del sistema", "System notice")} · ${E2(`hace ${hace(m.at)}`, `${hace(m.at)} ago`)}`,
        tag: m.oculto ? E2("OCULTO", "HIDDEN") : m.compa ? "EL COMPA" : m.fst === "review" ? E2("FOTO EN REVISIÓN", "PHOTO IN REVIEW") : undefined, tone: m.oculto ? "danger" : m.compa ? "action" : m.fst === "review" ? "neutral" : undefined,
        actions: k.puedeDecidir && !m.oculto && (m.de === "user" || m.de === "business") ? [{ label: E2("Ocultar", "Hide"), variant: "secondary", onClick: () => setConf({ titulo: E2("¿Por qué se oculta este mensaje?", "Why is this message hidden?"), sub: E2("Quien lo escribió ve el motivo. La conversación sigue.", "Its author sees the reason. The conversation continues."), plantillas: P.hide, peligro: true, nota: "persona", hacer: (x) => chatOcultarMensaje(k.id, m.id, x) }) }] : undefined,
      }))} /> : null;
      acts = [
        { l: E2("Todo bien", "All good"), v: "action", icon: "check", onClick: () => setConf({ titulo: E2("¿Por qué está bien?", "Why is it fine?"), plantillas: P.keep, nota: "interna", hacer: (x) => decidirChat(k.id, "mantener", x) }) },
        { l: E2("Resuelto", "Resolved"), v: "ghost", icon: "shield", onClick: () => setConf({ titulo: E2("¿Qué se hizo?", "What was done?"), plantillas: [E2("Se ocultaron los mensajes que no cumplían las reglas.", "Messages that broke the rules were hidden."), E2("Se sancionó a la cuenta desde Usuarios.", "The account was sanctioned from Users."), E2("El negocio ya bloqueó a la persona.", "The business already blocked the person.")], nota: "interna", hacer: (x) => decidirChat(k.id, "resuelto", x) }) },
        ...(t ? [{ l: E2("Ver al vecino", "View the neighbor"), v: "ghost", icon: "users", onClick: () => router.push(`/admin/usuarios/${t.vecino_id}`) }] : []),
        ...(conCompa && !t?.compa_off ? [{ l: E2("Apagar El Compa aquí", "Turn off El Compa here"), v: "ghost", icon: "ban", onClick: () => setConf({ titulo: E2("¿Por qué se apaga El Compa en esta conversación?", "Why is El Compa turned off in this conversation?"), peligro: true, sub: E2("El Compa deja de contestar en esta conversación; el negocio la sigue viendo y contestando como siempre. Queda en el historial.", "El Compa stops replying in this conversation; the business still sees it and replies as usual. It stays in the history."),
          plantillas: [E2("Contestó algo que no está en la página del negocio.", "It replied with something that isn't on the business page."), E2("Prometió algo que el negocio no ofrece.", "It promised something the business doesn't offer."), E2("El vecino pidió hablar solo con el negocio.", "The neighbor asked to talk only with the business.")], nota: "interna", hacer: (x) => compaHilo(k.id, false, x) }) }] : []),
        ...(conCompa && n ? [{ l: E2("El Compa en el negocio", "El Compa for the business"), v: "ghost", icon: "store", onClick: () => router.push(`/admin/negocios/${n.id}?tab=compa`) }] : []),
      ];
    }
    if (k.queue === "rec" && "rec" in k && k.rec) {
      const r = k.rec;
      cuerpoB.push({ type: "kv", cols: 2, items: [{ k: E2("CATEGORÍA", "CATEGORY"), v: r.cat ?? "—" }, { k: E2("DÓNDE", "WHERE"), v: r.where === "sin_local" ? E2("Sin local (en casa / a domicilio)", "No storefront (home-based / mobile)") : r.address ?? "—" }, { k: E2("CONTACTO", "CONTACT"), v: r.contact_phone ?? E2("No dejó", "Not provided") }, { k: E2("CÓMO LO CONOCE", "HOW THEY KNOW IT"), v: (({ cli: E2("Es cliente", "Is a customer"), fam: E2("Es de un familiar o amigo", "Belongs to a relative or friend"), mio: E2("Es suyo", "It's theirs") }) as Record<string, string>)[r.how_known ?? ""] ?? r.how_known ?? "—" }, { k: E2("CIUDAD", "CITY"), v: r.ciudad }, { k: E2("RECOMENDÓ", "RECOMMENDED BY"), v: r.quien ?? E2("Vecino con sesión", "Signed-in neighbor") }] });
      if (r.note) cuerpoB.push({ type: "note", tone: "ink", icon: "quote", t: E2(`POR QUÉ LO RECOMIENDA · «${r.note}»`, `WHY THEY RECOMMEND IT · “${r.note}”`) });
      const par = ("parecidos" in k ? k.parecidos : []).filter(Boolean) as NonNullable<Caso["negocio"]>[];
      if (par.length) {
        cuerpoB.push({ type: "group", k: E2("¿YA EXISTE?", "ALREADY LISTED?") });
        extra = <A.AdminList rows={par.map((p) => ({ image: p.cover ?? undefined, initials: p.cover ? undefined : p.name.slice(0, 1), title: p.name, sub: `${p.cat}${p.address ? ` · ${p.address}` : ""}`, chevron: true, onClick: () => router.push(`/admin/negocios/${p.id}`) }))} />;
      }
      acts = [
        { l: E2("Crear semilla", "Create seed"), v: "action", icon: "plus", off: !r.cat, onClick: () => run(() => crearSemilla(k.id), () => ir({ caso: null })) },
        { l: E2("Ya existe", "Already listed"), icon: "check", off: !par.length, onClick: () => setConf({ titulo: E2("¿Cuál negocio es?", "Which business is it?"), sub: E2("La recomendación queda enlazada a ese negocio.", "The recommendation is linked to that business."), cta: E2("Guardar", "Save"), elegir: { label: E2("ES ESTE", "IT'S THIS ONE"), items: par.map((p) => ({ k: p.id, l: p.name })) }, plantillas: [E2("Ya estaba en To’Latino", "Already on To’Latino")], nota: "interna", hacer: (m, e) => decidirRec(k.id, "existe", m, e) }) },
        { l: E2("Descartar", "Discard"), v: "danger", icon: "close", onClick: () => setConf({ titulo: E2("¿Por qué se descarta?", "Why is it discarded?"), peligro: true, nota: "interna", hacer: (m) => decidirRec(k.id, "descartar", m) }) },
      ];
    }
    // 9n · Incidencia de entrega (k.queue === "entrega"): qué pasó, la prueba y el repartidor; «Resolver» con motivo (dlv:editar).
    if (esEntrega && "incidencia" in k && k.incidencia) {
      const i = k.incidencia, PR: Record<string, string> = { foto: E2("foto", "photo"), codigo: E2("código del cliente", "customer code"), negocio: E2("marcado por el negocio", "marked by the business") };
      cuerpoB.push({ type: "note", tone: i.kind === "accidente" ? "danger" : "warn", icon: i.kind === "accidente" ? "warning" : "truck", t: en ? i.nota.en || i.nota.es : i.nota.es });
      cuerpoB.push({ type: "rows", items: [
        { icon: "users", t: i.rep, s: E2("Repartidor · su 360° con entregas, incidencias y sanciones", "Driver · their 360° with deliveries, incidents and sanctions"), chev: true, onClick: () => router.push(`/admin/repartidores/${i.repId}`) },
        ...(i.numero ? [{ icon: "bag", t: E2(`Pedido #${i.numero}`, `Order #${i.numero}`), s: i.prueba ? `${E2("Prueba", "Proof")}: ${i.prueba.split(",").map((p) => PR[p] ?? p).join(" · ")}` : E2("Sin prueba de entrega todavía", "No proof of delivery yet"), chev: false,
          acts: i.foto ? [{ l: E2("Ver foto", "View photo"), v: "secondary", icon: "image", onClick: () => window.open(`/api/entrega/foto/${i.foto}`, "_blank", "noopener") }] : undefined }] : []),
      ] });
      acts = i.cobro ? [{ l: E2("Decidir el cobro", "Decide the payment"), icon: "dollar", onClick: () => router.push(`/admin/repartidores?tab=cobros${i.numero ? `&num=${encodeURIComponent(i.numero)}` : ""}`) }]
        : "puedeResolver" in k && k.puedeResolver ? [{ l: E2("Resolver", "Resolve"), icon: "check", onClick: () => setConf({ titulo: E2("¿Cómo se resolvió?", "How was it resolved?"), cta: E2("Resolver", "Resolve"),
        plantillas: [E2("Hablamos con el repartidor y el negocio", "We talked to the driver and the business"), E2("La prueba de la entrega está bien", "The proof of delivery is fine"), E2("Fue un accidente: nadie salió herido", "It was an accident: no one was hurt"), E2("Se sancionó en Repartidores", "Sanctioned in Drivers")],
        sub: E2("Queda en la auditoría. Para sancionar, abre el 360° del repartidor.", "It stays in the audit log. To sanction, open the driver's 360°."), nota: "interna", hacer: (m) => dlvResolver(i.id, m) }) }] : [];
    }
    // 5d · Casos de la Comunidad (rep de publicaciones y comentarios, repUsr, apel y fotos de la Comunidad): ./ColasComunidad.tsx.
    const com = cuerpoComunidad(k, { setConf, run, fuera: () => ir({ caso: null }), abrir: (h) => window.open(h, "_blank", "noopener"), mirar: async (id, tipo) => {
      const r = await fetch(`/api/medios/legal/${id}`, { cache: "no-store" }).catch(() => null), b = r?.ok ? await r.blob().catch(() => null) : null;
      if (!b) return { ok: false, mensaje: E2("No se pudo abrir. Prueba otra vez en un momento.", "It couldn’t be opened. Try again in a moment.") };
      setAbierto({ caso: k.id, src: URL.createObjectURL(b), tipo });
      return { ok: true, mensaje: E2("Abierto. Quedó en la auditoría.", "Opened. It's in the audit log.") };
    }, usuario: (id) => router.push(`/admin/usuarios/${id}`), apelarDias, ahora, E2 });
    if (com) { cuerpoB.push(...com.bloques); acts = com.acts; extra = null; }
    if ("legal" in k && k.legal && abierto?.caso === k.id) extra = (
      <div style={{ position: "relative", height: 300, flexShrink: 0, borderRadius: 18, overflow: "hidden", background: "var(--tl-ink)" }}>
        {abierto.tipo === "mp4" ? <video src={abierto.src} controls playsInline preload="metadata" data-video-retenido style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
          : <div data-imagen-retenida style={{ width: "100%", height: "100%", backgroundImage: fotoFondo(abierto.src), backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center" }} />}
      </div>);
    // 6a · Eventos a revisar (k.queue === "evt"): ./ColasEventos.tsx.
    const evt = cuerpoEventos(k, { setConf, abrir: (h) => (h.startsWith("/admin/") ? router.push(h) : window.open(h, "_blank", "noopener")), negocio: (id) => router.push(`/admin/negocios/${id}`), E2 });
    if (evt) { cuerpoB.push(...evt.bloques); acts = evt.acts; extra = null; }
    // 9dd-10 · Por firmar (k.queue === "firmar"): la liberación a dos firmas de DoorDash que espera la segunda: ./ColasDrive.tsx.
    const drv = cuerpoDrive(k, { setConf, abrir: (h) => router.push(h), E2 });
    if (drv) { cuerpoB.push(...drv.bloques); acts = drv.acts; extra = null; }
    // DO-3 · Doctores: a quién llamar porque su cita de hoy se canceló: ./ColasParada.tsx.
    const par = cuerpoParada(k, { setConf, usuario: (id) => router.push(`/admin/usuarios/${id}`), E2 });
    if (par) { cuerpoB.push(...par.bloques); acts = par.acts; extra = null; }
    // Ig-7 · Avisos de velorio (k.queue === "velorio"): ./ColasVelorio.tsx.
    const vel = k.queue === "velorio" ? cuerpoVelorio(k, { setConf, E2 }) : null;
    if (vel) { cuerpoB.push(...vel.bloques); acts = vel.acts; extra = null; }
    // 23 dic · Negocios reportados (k.queue === "repNeg"): ./ColasReportes.tsx.
    const rpn = k.queue === "repNeg" ? cuerpoReportes(k, { setConf, abrir: (h) => window.open(h, "_blank", "noopener"), E2 }) : null;
    if (rpn) { cuerpoB.push(...rpn.bloques); acts = rpn.acts; extra = null; }
    // 24 dic · Derechos de autor (k.queue === "dmca"): ./ColasDerechos.tsx.
    const dca = k.queue === "dmca" ? cuerpoDerechos(k, { setConf, abrir: (h) => window.open(h, "_blank", "noopener"), E2 }) : null;
    if (dca) { cuerpoB.push(...dca.bloques); acts = dca.acts; extra = null; }
    // KG + JP · Meses de planes (k.queue === "plan"): ./ColasPlan.tsx.
    const plm = k.queue === "plan" ? cuerpoPlan(k, { setConf, abrir: (h) => router.push(h), E2 }) : null;
    if (plm) { cuerpoB.push(...plm.bloques); acts = plm.acts; extra = null; }
    // 9al-7 · Alcohol: la licencia de licor (k.queue === "lic", dos personas) y la cola de alcohol (k.queue === "alc"): ./ColasAlcohol.tsx.
    const alc = k.queue === "alc" || k.queue === "lic" ? cuerpoAlcohol(k, { setConf, run, fuera: () => ir({ caso: null }), usuario: (id) => router.push(`/admin/usuarios/${id}`), negocio: (id) => router.push(`/admin/negocios/${id}?tab=alc`), E2 }) : null;
    if (alc) { cuerpoB.length = 0; cuerpoB.push(...alc.bloques); acts = alc.acts; extra = alc.extra; }
    const arriba = k.queue === "medios" || ("cambio" in k && !!k.cambio) || ("cambioNeg" in k && !!k.cambioNeg);
    const retira = ("cambio" in k && !!k.cambio?.retira) || ("cambioNeg" in k && !!k.cambioNeg?.retira);
    if (conf) return <><ConfirmarMotivo objeto={titulo} c={conf} desk={false} onBack={() => setConf(null)} onDone={hecho} /></>;
    // 30 nov (0260) · Lo suyo: sin decidir (cada acción lo exige); «Asignar a…» sí, a otra persona (equipoDeCola no ofrece a quien es el caso).
    if (suyo) acts = [];
    // 9n · Asignar este caso a alguien del equipo (quien reparte) y lo que hacen los atajos A/R.
    if (puedeRepartir) acts = [...acts, { l: k.assigned_to ? E2("Asignar a otra persona", "Assign to someone else") : E2("Asignar a…", "Assign to…"), v: "secondary", icon: "users", onClick: () => asignarA([k.id]) }];
    actsRef.current = k.puedeDecidir ? acts : [];
    return (
      <>
        <PanelBloques bloques={out} h1={22} />
        {notas}
        {extra && arriba ? extra : null}
        {filaNeg}
        <PanelBloques bloques={cuerpoB} />
        {extra && !arriba ? extra : null}
        {k.queue === "sello" ? <A.AdminNote tone="ink" icon="shield">{E2("Nunca se piden documentos de identidad para el sello.", "Identity documents are never requested for the seal.")}</A.AdminNote> : null}
        {k.puedeDecidir ? <PanelBloques bloques={[{ type: "acts", items: acts.map((a) => ({ ...a, off: a.off || pend })) }]} /> : null}
        {/* ADM-20 · Quien pidió el cambio lo retira (aunque su rol no decida la cola); aplicarlo o rechazarlo sigue siendo de otra persona. */}
        {retira ? <PanelBloques bloques={[{ type: "acts", items: [botonRetirar(E2, k.id, setConf, pend)] }]} /> : null}
      </>
    );
  }

  // 9n · Lote (escritorio): la barra de selección del sistema (SelectionBar) con Tomar, Asignar a… y Soltar.
  const lote: Bloque | null = !desk || !puedeAprobar ? null : sel ? { type: "bulk", t: E2(`${sel.length} ${sel.length === 1 ? "elegido" : "elegidos"}`, `${sel.length} selected`), allL: E2("Todos", "All"), onAll: () => setSel(casos.filter((x) => x.queue !== "ticket").map((x) => x.id)), onClose: () => setSel(null),
    acts: [{ l: E2("Tomar", "Take"), icon: "check", off: !sel.length || pend, onClick: () => run(() => tomarLote(sel), () => setSel(null)) },
      ...(puedeRepartir ? [{ l: E2("Asignar a…", "Assign to…"), icon: "users", off: !sel.length || pend, onClick: () => asignarA(sel) }, { l: E2("Soltar", "Release"), icon: "close", off: !sel.length || pend, onClick: () => run(() => asignarCaso(sel, null), () => setSel(null)) }] : [])] }
    : { type: "acts", items: [{ l: E2("Elegir varios", "Select several"), v: "secondary", icon: "check", onClick: () => { setSel([]); ir({ caso: null }); } }, ...(esAdmin ? [{ l: E2("Quién ve cada cola · feriados", "Who sees each queue · holidays"), v: "secondary", icon: "users", onClick: () => ir({ ajustes: "1", caso: null }) }] : [])] };
  const columnaLista = (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
      <PanelBloques bloques={lista} h1={desk ? 26 : 22} />
      {lote ? <PanelBloques bloques={[lote]} /> : null}
      {desk && !sel ? <A.AdminNote tone="ink" icon="info">{E2("Atajos: J siguiente · K anterior · A aprobar · R rechazar.", "Shortcuts: J next · K previous · A approve · R reject.")}</A.AdminNote> : null}
      {regla ? <A.AdminNote tone="ink" icon={regla.icon}>{`${E2("Plazo de esta cola", "Deadline for this queue")}: ${(cola && slas[cola]) ?? regla.sla} h${regla.regla ? ` · ${textoCola(regla.regla[en ? 1 : 0], cfgTxt).replace("{horas}", horasTxt(ayudaH, !en))}` : ""}`}</A.AdminNote> : null}
      {casos.length ? <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{tarjetas}</div>
        : <PanelBloques bloques={[{ type: "empty", icon: "check", t: E2("Nada por aquí", "Nothing here"), s: E2("Esta cola está al día con los filtros que elegiste.", "This queue is up to date with the filters you chose.") }]} />}
      {/* 9n-3 · De a 50 casos por página (antes se cortaba en 200 sin avisar): el contador y las pestañas cuentan TODOS. */}
      {hay > porPagina ? <A.Pager label={`${(pag - 1) * porPagina + 1}–${Math.min(hay, pag * porPagina)} · ${hay}`} hasPrev={pag > 1} hasNext={pag * porPagina < hay} onPrev={() => ir({ pag: String(pag - 1), caso: null })} onNext={() => ir({ pag: String(pag + 1), caso: null })} /> : null}
      {fusiones.hay ? <FusionesConDinero {...fusiones} en={en} abrir={(h) => router.push(h)} /> : null}
    </div>
  );
  if (conf && !caso) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />
      <Toast t={toast} desk={desk} />
    </div>);
  // 9n · Colas › Ajustes (solo un Admin): quién ve cada cola, los plazos (en Configuración › Colas) y los feriados del equipo.
  if (ajustes) {
    const AB: Bloque[] = [{ type: "head", eye: E2("COLAS · AJUSTES", "QUEUES · SETTINGS"), t: E2("Quién ve cada cola", "Who sees each queue"), s: E2("Además del rol, la matriz de permisos (Colas) y las ciudades de cada persona deciden. Cada cambio pide el motivo y queda en la auditoría.", "Besides the role, the permissions matrix (Queues) and each person's cities decide. Every change asks for a reason and stays in the audit log."), onBack: () => ir({ ajustes: null }), h1: desk ? 26 : 22 },
      { type: "note", tone: "info", icon: "clock", t: E2("El plazo de cada cola y cuánto dura un caso tomado se cambian en Sistema › Configuración › Colas.", "Each queue's deadline and how long a taken case lasts are changed in System › Configuration › Queues."), cta: E2("Ir", "Go"), onCta: () => router.push("/admin/sistema/configuracion") }];
    AB.push({ type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: ORDEN_COLAS.map((q) => ({ key: q, icon: COLAS[q].icon, t: qn(q), s: E2(`Plazo ${slas[q] ?? COLAS[q].sla} h`, `Deadline ${slas[q] ?? COLAS[q].sla} h`), chev: false,
      acts: ajustes.roles.filter((r) => r.key !== "admin").map((r) => { const on = (ajustes.vis[q] ?? []).includes(r.key); return { l: r.nombre, v: on ? "primary" : "secondary", onClick: () => setConf({ titulo: on ? E2(`Quitar «${COLAS[q].es}» a ${r.nombre}`, `Remove “${COLAS[q].en}” from ${r.nombre}`) : E2(`Dar «${COLAS[q].es}» a ${r.nombre}`, `Give “${COLAS[q].en}” to ${r.nombre}`), cta: E2("Guardar", "Save"), sub: on ? E2("Ese rol deja de ver esta cola (y sus casos tomados vuelven a la cola cuando venzan).", "That role stops seeing this queue (and its taken cases go back to the queue when they expire).") : E2("Ese rol empieza a ver esta cola.", "That role starts seeing this queue."), plantillas: [E2("Cambio de responsabilidades", "Change of responsibilities"), E2("Lo pidió el fundador", "The founder asked for it")], nota: "interna", hacer: (m) => colaVisibilidad(q, r.key, !on, m) }) }; }) })) });
    AB.push({ type: "group", k: E2("FERIADOS DEL EQUIPO · EL PLAZO DE SOPORTE NO LOS CUENTA", "TEAM HOLIDAYS · THE SUPPORT DEADLINE DOESN'T COUNT THEM") });
    AB.push({ type: "rows", items: ajustes.feriados.length ? ajustes.feriados.map((f) => ({ key: f.id, icon: "calendar", t: `${f.dia} · ${f.nombre}`, s: f.ciudad ?? E2("Todas las ciudades", "All cities"), chev: false,
      acts: [{ l: E2("Quitar", "Remove"), v: "secondary", onClick: () => run(() => quitarFeriadoEquipo(f.id)) }] })) : [{ icon: "calendar", t: E2("Sin feriados", "No holidays"), s: E2("Lunes a viernes cuentan todos (Configuración › Soporte).", "Monday to Friday all count (Configuration › Support)."), chev: false }] });
    AB.push({ type: "acts", items: [{ l: E2("Agregar un feriado", "Add a holiday"), v: "secondary", icon: "plus", onClick: () => setConf({ titulo: E2("Feriado del equipo", "Team holiday"), cta: E2("Guardar", "Save"), sub: E2("El motivo es el nombre del feriado. El plazo de Soporte no cuenta ese día.", "The reason is the holiday's name. The Support deadline doesn't count that day."),
      valor: { k: E2("FECHA (AAAA-MM-DD)", "DATE (YYYY-MM-DD)"), ini: "", max: 10 }, elegir: { label: E2("DÓNDE", "WHERE"), items: [{ k: "todas", l: E2("Todas las ciudades", "All cities") }, ...ajustes.ciudades.map((c) => ({ k: c.id, l: c.nombre }))] },
      plantillas: [E2("Navidad", "Christmas"), E2("Año Nuevo", "New Year's Day"), E2("Día de Acción de Gracias", "Thanksgiving"), E2("Día de la Independencia", "Independence Day")], nota: "interna", hacer: (m, e, v) => feriadoEquipo(v, e === "todas" ? null : e, m) }) }] });
    return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={AB} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></div>;
  }
  return (
    <>
      {caso && !lado ? (
        desk ? (
          <>{columnaLista}
            <div onClick={() => ir({ caso: null })} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(11,14,18,.45)", display: "flex", justifyContent: "center", alignItems: "flex-start", paddingTop: 70 }}>
              <div role="dialog" aria-modal="true" aria-label={E2("Caso", "Case")} onClick={(e) => e.stopPropagation()} style={{ width: 600, maxHeight: "86vh", overflowY: "auto", padding: 18, borderRadius: 24, background: "var(--tl-white)", display: "flex", flexDirection: "column", gap: 14 }}>{detalle}</div>
            </div>
          </>
        ) : <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>{detalle}</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: lado && caso ? "minmax(0,1fr) 400px" : "minmax(0,1fr)", gap: 24, alignItems: "start" }}>
          {columnaLista}
          {lado && caso ? <aside style={{ position: "sticky", top: 76, maxHeight: "calc(100vh - 92px)", overflowY: "auto", padding: 16, borderRadius: 22, background: "var(--tl-white)", border: "1px solid rgba(11,14,18,.08)", display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span style={{ font: "700 9.5px 'JetBrains Mono',monospace", letterSpacing: ".14em", color: "rgba(11,14,18,.6)" }}>{E2("CASO", "CASE")}</span>
              <span role="button" aria-label={E2("Cerrar", "Close")} onClick={() => ir({ caso: null })} {...tec(() => ir({ caso: null }))} style={{ width: 32, height: 32, borderRadius: 10, background: "rgba(11,14,18,.05)", display: "grid", placeItems: "center", cursor: "pointer" }}><Icono name="close" size={15} /></span></div>
            {detalle}</aside> : null}
        </div>
      )}
      <Toast t={toast} desk={desk} />
    </>
  );
}

/* dinero fijo: super admin (cifras de contabilidad del equipo, siempre con dos decimales) */
