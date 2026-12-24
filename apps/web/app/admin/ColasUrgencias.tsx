"use client";
/* E-2 (mandato E de Auto; plan auto-e.md, cambios 6 y 14) · Super Admin › Colas › Urgencias de Auto, con los bloques del sistema como Colas › Cotizaciones y piezas.
   Cada fila: número, tipo de auxilio, subcategoría, ciudad, minutos esperando, a cuántos negocios fue (y cuáles) y quién la tomó; «nadie respondió»
   resaltado. Nunca la persona, el vehículo, la nota ni el lugar: el servidor no los trae (lib/admin-urgencias.ts). Comparado con Openbay (el operador ve
   primero lo que nadie respondió y lo escala) y Thumbtack Pro (minutos de respuesta a la vista). */
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { UrgAdminFila } from "@/lib/admin-urgencias";
import type { CaidasAdmin } from "@/lib/urgencia-reclamo";
import { useAncho } from "./Colas";
import { useE2 } from "./idioma-admin";
import { fechaConSigla } from "@/lib/zona";
import { useCaidas } from "./UrgenciasCaidas";

const SUBS = (E2: (es: string, en: string) => string): [string, string][] => [["NEG-AUTO-34", E2("Grúas", "Towing")], ["NEG-AUTO-35", E2("Auxilio en carretera", "Roadside assistance")], ["NEG-AUTO-33", E2("Cerrajero", "Locksmith")]];
const cuando = (iso: string, en: boolean, tz: string) => fechaConSigla(iso, !en, tz, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function UrgenciasAdmin({ filas, sigue, nombres, sub, nadie, caidas }: { filas: UrgAdminFila[]; sigue: string | null; nombres: Record<string, string>; sub: string | null; nadie: boolean; caidas: CaidasAdmin | null }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x";
  const [sel, setSel] = useState<string | null>(null), revisar = useCaidas(caidas, nombres);
  const ciu = (id: string) => nombres[id] ?? id.toUpperCase();
  const url = (p: { sub?: string | null; nadie?: boolean; despues?: string }) => { const u = new URLSearchParams(); const s2 = p.sub === undefined ? sub : p.sub, n = p.nadie ?? nadie;
    if (s2) u.set("sub", s2); if (n) u.set("nadie", "1"); if (p.despues) u.set("despues", p.despues); return `/admin/colas/urgencias${u.size ? `?${u}` : ""}`; };
  const subN = (id: string | null) => SUBS(E2).find((y) => y[0] === id)?.[1] ?? E2("Sin subcategoría", "No subcategory");
  const ST: Record<UrgAdminFila["st"], { t: string; tone: string }> = { busca: { t: E2("BUSCANDO", "SEARCHING"), tone: "action" }, tomada: { t: E2("TOMADA", "TAKEN"), tone: "ok" },
    nadie: { t: E2("NADIE RESPONDIÓ", "NOBODY REPLIED"), tone: "danger" }, cerrada: { t: E2("CANCELADA", "CANCELLED"), tone: "neutral" } };
  const minT = (x: UrgAdminFila) => x.st === "busca" ? E2(`${x.min} min esperando`, `${x.min} min waiting`) : x.st === "tomada" ? E2(`la tomaron en ${x.min} min`, `taken in ${x.min} min`) : E2(`esperó ${x.min} min`, `waited ${x.min} min`);
  const tipo = (x: UrgAdminFila) => (en ? x.tipo?.en : x.tipo?.es) || x.tipo?.es || "";
  const f = sel ? filas.find((x) => x.id === sel) ?? null : null;
  const aviso: Bloque = { type: "note", tone: "info", icon: "shield", t: E2("El equipo ve solo la ciudad, el tipo de auxilio, los minutos y los negocios. Nunca la persona, el vehículo, la nota ni el lugar donde está.", "The team sees only the city, the kind of help, the minutes and the businesses. Never the person, the vehicle, the note or where they are.") };

  if (f) {
    const B: Bloque[] = [
      { type: "head", eye: E2("COLAS · URGENCIA DE AUTO", "QUEUES · AUTO EMERGENCY"), t: f.numero, s: `${tipo(f)} · ${ciu(f.ciudad)}`, onBack: () => setSel(null), h1: desk ? 26 : 22 },
      { type: "kv", cols: 2, items: [{ k: E2("ESTADO", "STATUS"), v: ST[f.st].t }, { k: E2("PEDIDA", "SENT"), v: cuando(f.at, en, f.tz) }, { k: E2("MINUTOS", "MINUTES"), v: minT(f) },
        { k: E2("SUBCATEGORÍA", "SUBCATEGORY"), v: subN(f.sub) }, { k: E2("CIUDAD", "CITY"), v: ciu(f.ciudad) }, { k: E2("LA TOMÓ", "TAKEN BY"), v: f.tomo ?? "—" }] },
      f.negocios.length ? { type: "rows", k: E2(`LA RECIBIERON ${f.negocios.length} NEGOCIOS`, `${f.negocios.length} BUSINESSES GOT IT`), items: f.negocios.map((n, i): Fila => ({ key: `n${i}`, icon: "store", t: n, chev: false })) }
        : { type: "empty", icon: "store", t: E2("Sin negocios", "No businesses"), s: E2("Esta urgencia no llegó a ningún negocio.", "This emergency reached no business.") },
    ];
    const PQ = { cancelled: E2("La canceló", "Cancelled it"), late: E2("No llegó a su hora", "Did not arrive on time"), not_there: E2("Dijo que llegó; la persona dice que no", "Marked arrived; the person says no"), address: E2("Dijo que la dirección está mal", "Said the address is wrong") };
    if (f.fallaron.length) B.push({ type: "rows", k: E2(`LA DEJARON · VA EN LA SALIDA ${f.salidas}`, `DROPPED BY · ON ROUND ${f.salidas}`), items: f.fallaron.map((x, i): Fila => ({ key: `f${i}`, icon: "close", t: x.nombre, s: PQ[x.porque], chev: false })) });
    if (f.st === "nadie" && !f.suyo) B.push({ type: "note", tone: "warn", icon: "warning", t: E2("Nadie la tomó a tiempo. A la persona ya se le dijo que no se cobró nada y que puede mandarla otra vez o llamar directo; revisa por qué ninguno de estos negocios respondió.", "Nobody took it in time. The person was already told nothing was charged and that they can send it again or call one directly; check why none of these businesses replied.") });
    if (f.suyo) B.push({ type: "note", tone: "info", icon: "lock", t: E2("Esta urgencia es tuya o va a un negocio tuyo: la revisa otra persona del equipo.", "This emergency is yours or goes to a business of yours: another team member reviews it.") });
    B.push(aviso);
    return <PanelBloques bloques={B} h1={desk ? 26 : 22} />;
  }
  const B: Bloque[] = [
    { type: "head", eye: E2("COLAS · AUTO", "QUEUES · AUTO"), t: E2("Urgencias en carretera", "Roadside emergencies"), s: E2("Las urgencias de los últimos 7 días de la ciudad que elegiste arriba, las más nuevas primero. Lo que nadie respondió sale marcado.", "Emergencies from the last 7 days for the city you chose above, newest first. What nobody answered is marked."), onBack: () => router.push("/admin/colas"), h1: desk ? 26 : 22 },
    { type: "tabs", items: [{ l: E2("Todas", "All"), on: !nadie, onClick: () => router.push(url({ nadie: false })) }, { l: E2("Nadie respondió", "Nobody replied"), on: nadie, onClick: () => router.push(url({ nadie: true })) }] },
    { type: "chips", k: E2("SUBCATEGORÍA", "SUBCATEGORY"), items: [{ l: E2("Todas", "All"), v: !sub ? "selected" : "filter", onClick: () => router.push(url({ sub: null })) },
      ...SUBS(E2).map(([k, l]) => ({ l, v: sub === k ? "selected" : "filter", onClick: () => router.push(url({ sub: k })) }))] },
  ];
  B.push(filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filas.map((x): Fila => ({ key: x.id, icon: "truck", t: `${x.numero} · ${tipo(x)}`,
    s: [subN(x.sub), ciu(x.ciudad), minT(x), E2(`${x.negocios.length} ${x.negocios.length === 1 ? "negocio" : "negocios"}`, `${x.negocios.length} ${x.negocios.length === 1 ? "business" : "businesses"}`), cuando(x.at, en, x.tz)].join(" · "),
    tag: x.suyo ? E2("TUYA", "YOURS") : ST[x.st].t, tone: x.suyo ? "neutral" : ST[x.st].tone, onClick: () => setSel(x.id) })) }
    : { type: "empty", icon: "truck", t: E2("Nada por aquí", "Nothing here"), s: E2("Cuando alguien pida auxilio en carretera, aparece aquí.", "When someone asks for roadside help, it shows here.") });
  if (revisar.length) B.splice(1, 0, ...revisar, { type: "group", k: E2("URGENCIAS DE AUTO", "AUTO EMERGENCIES") });
  if (sigue) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => router.push(url({ despues: sigue })) }] });
  B.push(aviso);
  return <PanelBloques bloques={B} h1={desk ? 26 : 22} />;
}
