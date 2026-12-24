"use client";
/* C-2a (19 dic) · Super Admin › Colas › Cotizaciones y piezas, con los bloques del sistema como Colas › Constancias RAMP. La lista (número, tipo, rubro, servicio,
   ciudad, estado, a cuántos negocios fue y cuántos respondieron, fecha) y, al abrir una, lo que el equipo puede ver para moderar (plan C-2a §3): nombre con
   inicial, vehículo, respuestas, nota, «va por seguro», fotos y lo que respondió cada negocio. Nunca teléfono, dirección, placa ni VIN: el servidor no los trae.
   «Cerrar la solicitud» pide el motivo (lo ven la persona y los negocios) y una nota interna que queda en la auditoría.
   Comparado con Yelp (el equipo ve una solicitud de cotización con sus respuestas y la quita con un motivo) y Thumbtack (la solicitud y las respuestas de
   los profesionales en una sola vista de soporte, sin datos de contacto del cliente). */
import { refrescar } from "@/lib/nativo/senal";
import { usd as usdComun } from "@/lib/dinero-comun";
import { PanelBloques, fotoFondo, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CotAdminFila, FiltroCot } from "@/lib/admin-cotizaciones";
import type { SubAuto } from "@/lib/admin-urgencias";
import { filtroSubAuto } from "./FiltroSubAuto";
import { MOTIVOS_CIERRE } from "@/lib/admin-cotizaciones-comun";
import { FLOTA_CADA_ETIQ, FLOTA_TIPO_ETIQ } from "@/lib/solicitudes-comun";
import type { ResAdm } from "./acciones-colas";
import { cotizacionCerrar } from "./acciones-cotizaciones";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";
import { fechaConSigla } from "@/lib/zona";

type EF = (es: string, en: string) => string;
const estadoDe = (E2: EF): Record<string, { t: string; tone?: string }> => ({
  sent: { t: E2("ESPERANDO", "WAITING"), tone: "action" }, answered: { t: E2("CON RESPUESTAS", "ANSWERED"), tone: "signal" },
  used: { t: E2("ELEGIDA", "CHOSEN"), tone: "ok" }, expired: { t: E2("VENCIDA", "EXPIRED"), tone: "neutral" },
  cancelled: { t: E2("CERRADA", "CLOSED"), tone: "neutral" }, nobody: { t: E2("SIN NEGOCIO", "NO BUSINESS"), tone: "neutral" }, taken: { t: E2("TOMADA", "TAKEN"), tone: "neutral" },
});
const destinoDe = (E2: EF): Record<string, string> => ({
  sent: E2("Sin responder", "No reply yet"), rng: E2("Dio un rango", "Gave a range"), see: E2("Hay que verlo", "Needs a look"), no: E2("No lo hace", "Does not do it"),
  ten: E2("Tiene la pieza", "Has the part"), con: E2("La consigue", "Can get it"), expired: E2("Sin respuesta a tiempo", "No reply in time"), closed: E2("Cerrada", "Closed"),
  used: E2("Elegido", "Chosen"), taken: E2("Tomada", "Taken"), lost: E2("No elegido", "Not chosen"), cancelled: E2("Cancelada", "Cancelled"),
});
const usd = (c: unknown) => typeof c === "number" ? usdComun(c) : null;
/* Lo que respondió un negocio, en una línea (rango de una cotización o precio, condición y garantía de una pieza); solo cifras y la nota que escribió. */
function resumen(d: CotAdminFila["destinos"][number], E2: EF): string {
  const r = d.reply ?? {}, partes: string[] = [destinoDe(E2)[d.st] ?? d.st];
  const lo = usd(r.lo), hi = usd(r.hi), pr = usd(r.precio);
  if (lo && hi) partes.push(lo === hi ? lo : `${lo} – ${hi}`);
  if (pr) partes.push(pr);
  if (typeof r.cond === "string") partes.push(({ nueva: E2("nueva", "new"), usada: E2("usada", "used"), recon: E2("reconstruida", "remanufactured") } as Record<string, string>)[r.cond] ?? r.cond);
  if (typeof r.gar === "number") partes.push(E2(`garantía ${r.gar} días`, `${r.gar}-day warranty`));
  if (typeof r.dias === "number") partes.push(E2(`${r.dias} días`, `${r.dias} days`));
  if (typeof r.nota === "string" && r.nota) partes.push(`«${r.nota}»`);
  return partes.join(" · ");
}
const cuando = (iso: string, en: boolean, tz: string) => fechaConSigla(iso, !en, tz, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/* E-2 (cambio 13) · Filtro por familia y subcategoría, la vista «Sin respuesta» (lo que más lleva esperando primero) y «nadie respondió» resaltado.
   Comparado con Thumbtack Pro y Yelp for Business (tiempo de respuesta a la vista) y Openbay (el operador ve primero lo que nadie respondió). */
export function CotizacionesAdmin({ filas, sigue, nombres, puedeCerrar, subs = [], filtro = {} }: { filas: CotAdminFila[]; sigue: string | null; nombres: Record<string, string>; puedeCerrar: boolean; subs?: SubAuto[]; filtro?: FiltroCot }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x";
  const [sel, setSel] = useState<string | null>(null), [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); setSel(null); refrescar(router); };
  const ESTADO = estadoDe(E2);
  const ciu = (id: string) => nombres[id] ?? id.toUpperCase();
  const tipo = (f: CotAdminFila) => f.mode === "pz" ? E2("Pieza", "Part") : f.mode === "tr" ? E2("Traslado", "Transport") : f.flota ? E2("Flota", "Fleet") : E2("Cotización", "Quote");
  const nm = (b: { es: string; en: string }) => (en ? b.en : b.es);
  const rubro = (f: CotAdminFila) => f.rubro === "auto" ? "Auto" : f.rubro === "hogar" ? E2("Hogar", "Home") : f.rubro;
  const resp = (f: CotAdminFila) => f.destinos.filter((d) => d.reply !== null).length;
  const svc = (f: CotAdminFila) => (en ? f.svc?.en : f.svc?.es) || f.svc?.es || "";
  const abierta = (f: CotAdminFila) => f.st === "sent" || f.st === "answered";
  const f = sel ? filas.find((x) => x.id === sel) ?? null : null;
  const url = (p: Record<string, string | null>) => { const u = new URLSearchParams(); const v = { fam: filtro.fam ?? null, sub: filtro.sub ?? null, vista: filtro.vista ?? null, ...p };
    for (const [k, x] of Object.entries(v)) if (x) u.set(k, x); return `/admin/colas/cotizaciones${u.size ? `?${u}` : ""}`; };
  const subN = (x: CotAdminFila) => x.sub ? (en ? x.subEn ?? x.subEs : x.subEs) ?? x.sub : null;
  const espera = (m: number) => m < 60 ? E2(`${m} min sin respuesta`, `${m} min without a reply`) : m < 2880 ? E2(`${Math.floor(m / 60)} h sin respuesta`, `${Math.floor(m / 60)} h without a reply`) : E2(`${Math.floor(m / 1440)} días sin respuesta`, `${Math.floor(m / 1440)} days without a reply`);

  const cerrar = (x: CotAdminFila) => setConf({ titulo: E2(`Cerrar la solicitud ${x.numero}`, `Close request ${x.numero}`), cta: E2("Cerrar la solicitud", "Close the request"), peligro: true,
    sub: E2("La solicitud queda cerrada para todos los negocios y se avisa a la persona y a los negocios. El motivo que elijas es lo que ven; tu nota queda en la auditoría.", "The request closes for every business and the person and the businesses are told. The reason you choose is what they see; your note stays in the audit log."),
    elegir: { label: E2("MOTIVO PARA LA PERSONA Y LOS NEGOCIOS", "REASON FOR THE PERSON AND THE BUSINESSES"), items: Object.entries(MOTIVOS_CIERRE).map(([k, v]) => ({ k, l: en ? v.en : v.es })) },
    plantillas: [E2("Revisada contra las reglas del servicio", "Checked against the service rules")], nota: "interna", hacer: (m, e) => cotizacionCerrar(x.numero, e ?? "", m) });

  if (conf && f) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo objeto={`${tipo(f)} ${f.numero}`} c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />
      <Toast t={toast} desk={desk} />
    </div>);

  if (f) {
    const B: Bloque[] = [
      { type: "head", eye: E2(`COLAS · ${tipo(f).toUpperCase()}`, `QUEUES · ${tipo(f).toUpperCase()}`), t: f.numero, s: `${svc(f)} · ${ciu(f.ciudad)}`, onBack: () => setSel(null), h1: desk ? 26 : 22 },
      { type: "kv", cols: 2, items: [
        { k: E2("ESTADO", "STATUS"), v: f.nadie ? E2("NADIE RESPONDIÓ", "NOBODY REPLIED") : ESTADO[f.st]?.t ?? f.st }, { k: E2("PEDIDA", "SENT"), v: cuando(f.at, en, f.tz) },
        ...(subN(f) ? [{ k: E2("SUBCATEGORÍA", "SUBCATEGORY"), v: subN(f)! }] : []), ...(f.sinResp != null ? [{ k: E2("ESPERANDO", "WAITING"), v: espera(f.sinResp) }] : []),
        { k: E2("PERSONA", "PERSON"), v: f.quien }, { k: E2("VEHÍCULO", "VEHICLE"), v: f.veh ?? "—" },
        ...(f.pieza ? [{ k: E2("PIEZA", "PART"), v: f.pieza }] : []),
        ...(f.tr ? [{ k: E2("FECHA DESEADA", "WANTED DATE"), v: f.tr.fecha }, { k: E2("¿ENCIENDE?", "STARTS?"), v: f.tr.enc ? E2("Sí", "Yes") : E2("No", "No") }, { k: E2("¿RUEDA?", "ROLLS?"), v: f.tr.rueda ? E2("Sí", "Yes") : E2("No", "No") },
          { k: E2("LUGARES", "PLACES"), v: E2(`Solo la ciudad: ${ciu(f.ciudad)}`, `City only: ${ciu(f.ciudad)}`) }] : []),
        ...(f.flota ? [{ k: E2("VEHÍCULOS", "VEHICLES"), v: String(f.flota.n) }, { k: E2("TIPOS", "TYPES"), v: f.flota.tipos.map((t) => nm(FLOTA_TIPO_ETIQ[t])).join(", ") }, { k: E2("CADA CUÁNTO", "HOW OFTEN"), v: nm(FLOTA_CADA_ETIQ[f.flota.cada]) }] : []),
        ...(f.seguro !== null ? [{ k: E2("VA POR SEGURO", "INSURANCE CLAIM"), v: f.seguro ? E2("Sí", "Yes") : E2("No", "No") }] : []),
        { k: E2("NEGOCIOS", "BUSINESSES"), v: E2(`${f.destinos.length} · respondieron ${resp(f)}`, `${f.destinos.length} · ${resp(f)} replied`) }] },
      ...(f.nota ? [{ type: "note", tone: "info", icon: "chat", t: f.nota } as Bloque] : []),
    ];
    if (f.resp.length) B.push({ type: "rows", k: E2("SUS RESPUESTAS", "THEIR ANSWERS"), items: f.resp.map((r, i): Fila => ({ key: `r${i}`, icon: "help", t: en ? r.q.en : r.q.es, s: r.a, chev: false })) });
    if (f.fotos.length) B.push({ type: "photos", k: E2("FOTOS", "PHOTOS"), cols: 4, items: f.fotos.map((u) => ({ key: u, bg: fotoFondo(u, 240), onClick: () => window.open(u, "_blank", "noopener") })) });
    B.push(f.destinos.length ? { type: "rows", k: E2("LO QUE RESPONDIÓ CADA NEGOCIO", "WHAT EACH BUSINESS REPLIED"), items: f.destinos.map((d, i): Fila => ({ key: `d${i}`, icon: "store", t: d.nombre, s: resumen(d, E2), chev: false })) }
      : { type: "empty", icon: "store", t: E2("Sin negocios", "No businesses"), s: E2("Esta solicitud no tiene destinos.", "This request has no recipients.") });
    if (abierta(f) && f.suyo) B.push({ type: "note", tone: "info", icon: "lock", t: E2("Esta solicitud es tuya o va a un negocio tuyo: lo decide otra persona del equipo.", "This request is yours or goes to a business of yours: another team member decides it.") });
    else if (abierta(f) && puedeCerrar) B.push({ type: "acts", items: [{ l: E2("Cerrar la solicitud", "Close the request"), v: "danger", icon: "close", onClick: () => cerrar(f) }] });
    else if (abierta(f)) B.push({ type: "note", tone: "info", icon: "lock", t: E2("Tu rol ve la solicitud, pero no la cierra: lo hace quien modera.", "Your role sees the request but does not close it: whoever moderates does.") });
    else B.push({ type: "note", tone: "info", icon: "check", t: E2("Esta solicitud ya no está abierta: no hay nada que cerrar.", "This request is no longer open: there is nothing to close.") });
    B.push({ type: "note", tone: "info", icon: "shield", t: E2("El equipo ve el nombre con inicial, el vehículo, las respuestas, la nota y las fotos. Nunca el teléfono, la dirección (ni el lugar de recogida o entrega de un traslado), la placa ni el VIN.", "The team sees the first name and initial, the vehicle, the answers, the note and the photos. Never the phone, the address, the plate or the VIN.") });
    return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></div>;
  }

  const B: Bloque[] = [
    { type: "head", eye: E2("COLAS · AUTO Y HOGAR", "QUEUES · AUTO AND HOME"), t: E2("Cotizaciones, piezas, traslados y flotas", "Quotes, parts, transport and fleets"), s: E2("Las cotizaciones a hasta 3 negocios y las preguntas por una pieza, las más nuevas primero, de la ciudad que elegiste arriba. Ábrelas para moderar: se ve el nombre con inicial, el vehículo, las respuestas, la nota y las fotos, nunca el teléfono, la dirección, la placa ni el VIN.", "Quote requests to up to 3 businesses and part requests, newest first, for the city you chose above. Open one to moderate it: you see the first name and initial, the vehicle, the answers, the note and the photos, never the phone, the address, the plate or the VIN."), onBack: () => router.push("/admin/colas"), h1: desk ? 26 : 22 },
    { type: "tabs", items: [{ l: E2("Las más nuevas", "Newest"), on: filtro.vista !== "sin", onClick: () => router.push(url({ vista: null })) },
      { l: E2("Sin respuesta", "No reply yet"), on: filtro.vista === "sin", onClick: () => router.push(url({ vista: "sin" })) }] },
    ...filtroSubAuto({ subs, fam: filtro.fam ?? null, sub: filtro.sub ?? null, E2, en, sinSub: true, ir: (x) => router.push(url(x)) }),
    ...(filtro.vista === "sin" ? [{ type: "note", tone: "info", icon: "warning", t: E2("Lo que sigue esperando, lo que más lleva esperando primero. «Nadie respondió» = venció su plazo sin una sola respuesta.", "What is still waiting, longest first. «Nobody replied» = its time ran out without a single reply.") } as Bloque] : []),
  ];
  B.push(filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filas.map((x): Fila => ({ key: x.id, icon: x.mode === "pz" ? "store" : x.mode === "tr" ? "truck" : "quote", t: `${x.numero} · ${tipo(x)} · ${rubro(x)}`,
    s: [svc(x), ...(subN(x) ? [subN(x)!] : []), ciu(x.ciudad), ...(x.sinResp != null ? [espera(x.sinResp)] : []), E2(`${x.destinos.length} ${x.destinos.length === 1 ? "negocio" : "negocios"} · respondieron ${resp(x)}`, `${x.destinos.length} ${x.destinos.length === 1 ? "business" : "businesses"} · ${resp(x)} replied`), cuando(x.at, en, x.tz)].join(" · "),
    tag: x.suyo ? E2("TUYA", "YOURS") : x.nadie ? E2("NADIE RESPONDIÓ", "NOBODY REPLIED") : ESTADO[x.st]?.t ?? x.st, tone: x.suyo ? "neutral" : x.nadie ? "danger" : ESTADO[x.st]?.tone, onClick: () => setSel(x.id) })) }
    : { type: "empty", icon: "quote", t: E2("Nada por aquí", "Nothing here"), s: E2("Cuando alguien pida una cotización o pregunte por una pieza, aparece aquí.", "When someone asks for a quote or a part, it shows here.") });
  if (sigue) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => router.push(`${url({})}${url({}).includes("?") ? "&" : "?"}despues=${encodeURIComponent(sigue)}`) }] });
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></div>;
}
