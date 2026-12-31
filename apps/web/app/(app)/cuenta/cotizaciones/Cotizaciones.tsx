"use client";
/* Mis cotizaciones (Mi cuenta): las solicitudes que la persona mandó a los negocios, de Auto y de Hogar. Cada fila dice qué pidió, a cuántos negocios
   fue, cuántos respondieron y su estado en palabras; abre su página (/pre/{número}). Comparado con «Requests» de Thumbtack (la lista con su estado y
   cuántos profesionales respondieron) y «My quotes» de RepairPal y Openbay (cada cotización con su estado y el número de ofertas). «Ver más» pide la
   página siguiente por cursor al servidor. */
import { conRed } from "@/lib/con-red";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { EstadoSolicitud, MiSolicitud } from "@/lib/mis-solicitudes";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../Marco";
import { diaCorto } from "../fechas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { misSolicitudesMas } from "./acciones";
import type { ReactNode } from "react";

export function Cotizaciones({ dib, d, es, yo }: { dib?: ReactNode; d: { filas: MiSolicitud[]; sigue: string | null }; es: boolean; yo: Yo }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter(), ui = useCuentaUi();
  const [mas, setMas] = useState<MiSolicitud[]>([]), [sigue, setSigue] = useState<string | null | undefined>(undefined), [pend, ir] = useTransition();
  const filas = [...d.filas, ...mas.filter((z) => !d.filas.some((q) => q.numero === z.numero))], sig = sigue === undefined ? d.sigue : sigue;
  const EST: Record<EstadoSolicitud, [string, string]> = {
    esperando: [E2("ESPERANDO", "WAITING"), "action"], respuestas: [E2("CON RESPUESTAS", "HAS REPLIES"), "signal"], elegida: [E2("ELEGIDA", "CHOSEN"), "signal"],
    vencida: [E2("VENCIDA", "EXPIRED"), "neutral"], cancelada: [E2("CANCELADA", "CANCELED"), "neutral"], equipo: [E2("CERRADA POR EL EQUIPO", "CLOSED BY THE TEAM"), "neutral"],
  };
  const tipo = (x: MiSolicitud) => (x.mode === "pz" ? E2("Pieza", "Part") : x.mode === "tr" ? E2("Traslado", "Transport") : x.mode === "pq" ? E2("Cotización", "Quote") : x.mode === "em" ? E2("Urgencia", "Emergency") : E2("Pre-estimado", "Pre-estimate"));
  const B: Bloque[] = [];
  if (!filas.length) B.push({ type: "empty", dib, ic: "dollar", t: E2("Todavía no has pedido cotizaciones", "You have not asked for quotes yet"),
    s: E2("Pide un pre-estimado, una cotización o una pieza a los negocios de tu ciudad y aquí ves cada una con su estado.", "Ask businesses in your city for a pre-estimate, a quote or a part and every request shows here with its status."), cta: E2("Ver negocios", "See businesses"), onCta: () => router.push("/negocios") });
  else B.push({ type: "rows", rows: filas.map((x): Fila => {
    const est = x.mode === "em" && x.estado === "elegida" ? ([E2("TOMADA", "TAKEN"), "signal"] as [string, string]) : EST[x.estado];
    const a = x.enviados === 1 ? (x.negocio ?? E2("1 negocio", "1 business")) : E2(`${x.enviados} negocios`, `${x.enviados} businesses`);
    return { key: x.numero, ic: x.mode === "pz" ? "bag" : x.mode === "em" ? "warning" : x.mode === "pq" ? "dollar" : "image", t: `${tipo(x)} #${x.numero}`, tag: est,
      s: [es ? x.que.es : x.que.en || x.que.es, `${x.rubro === "auto" ? "Auto" : E2("Hogar", "Home")}`, diaCorto(x.at, x.tz, es)].filter(Boolean).join(" · "),
      x: x.enviados ? `${a} · ${x.respondieron === 1 ? E2("1 respondió", "1 replied") : E2(`${x.respondieron} respondieron`, `${x.respondieron} replied`)}` : undefined, chev: true, on: () => router.push(`/pre/${x.numero}`) };
  }) });
  if (sig) B.push({ type: "more", l: pend ? E2("Cargando…", "Loading…") : E2("Ver más", "Show more"),
    on: () => { if (!pend) ir(async () => { const r = await conRed(() => misSolicitudesMas(sig)); if (r.ok) { setMas([...mas, ...r.filas]); setSigue(r.sigue); } else ui.toast(E2("No se pudo cargar. Recarga la página.", "Could not load. Reload the page.")); }); } });
  return <Marco es={es} code="USR-COTIZACIONES" t={E2("Mis cotizaciones", "My quotes")} s={E2("LO QUE PEDISTE A LOS NEGOCIOS", "WHAT YOU ASKED BUSINESSES FOR")} blocks={B} yo={yo} ui={ui} />;
}
