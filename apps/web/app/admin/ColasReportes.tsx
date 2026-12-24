"use client";
/* 23 dic (carril Confianza, pieza 1) · Colas › Negocios reportados: el negocio o la propiedad, cómo está ahora, cuántas personas lo reportaron, sus motivos y
   sus notas (nunca quién reportó), y la decisión: se queda, se oculta o ya no está. Se compone con las piezas de siempre (PanelBloques, ConfirmarMotivo). El
   servidor vuelve a exigir todo (decidirRepNeg, acciones-colas.ts). */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import type { Caso } from "@/lib/admin-colas";
import { elegirCausa } from "@/lib/causa-oculto";
import { MOTIVOS_GRAVES, MOTIVOS_NEG } from "@/lib/reportar-negocio-comun";
import { fechaEn } from "@/lib/zona";
import { decidirRepNeg } from "./acciones-colas";
import type { Confirmar } from "./Colas";

type EF = (es: string, en: string) => string;
type Acc = { l: string; v?: string; icon?: string; off?: boolean; onClick: () => void };

export function tituloReportes(k: Caso, E2: EF): string | null {
  if (k.queue !== "repNeg") return null;
  const r = "repNeg" in k ? k.repNeg : null;
  if (r?.kind === "property") return `${E2("Propiedad reportada", "Reported property")}${r.cosa ? ` · ${E2(r.cosa.nombre.es, r.cosa.nombre.en)}` : ""}`;
  return `${E2("Negocio reportado", "Reported business")} · ${k.negocio?.name ?? ""}`;
}

export function cuerpoReportes(k: Caso, x: { setConf: (c: Confirmar) => void; abrir: (href: string) => void; E2: EF }): { bloques: Bloque[]; acts: Acc[] } | null {
  if (k.queue !== "repNeg" || !("repNeg" in k) || !k.repNeg) return null;
  const { E2 } = x, en = E2("", "x") === "x", r = k.repNeg, cosa = r.cosa, prop = r.kind === "property", M = MOTIVOS_NEG[r.kind];
  const cuando = (d: string) => fechaEn(d, !en, cosa?.tz, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const EST = { visible: E2("Se ve", "Visible"), oculto: E2("Ya no se ve: oculto", "Not visible: hidden"), suspendido: E2("Ya no se ve: suspendido", "Not visible: suspended"), cerrado: E2("Ya no se ve: cerrado", "Not visible: closed"),
    quitado: E2("Ya no se ve: lo quitaron", "Not visible: removed"), rentada: E2("Ya no se ve: rentada", "Not visible: rented"), vendida: E2("Ya no se ve: vendida", "Not visible: sold") };
  const cuenta = Object.keys(M).map((key) => ({ key, n: r.reportes.filter((y) => y.reason === key).length })).filter((y) => y.n);
  const bloques: Bloque[] = [
    { type: "kv", cols: 3, items: [{ k: E2("PERSONAS", "PEOPLE"), v: String(r.personas) }, { k: E2("ESTADO HOY", "STATUS TODAY"), v: cosa ? EST[cosa.estado] : EST.quitado, ...(cosa?.vivo ? {} : { fg: "var(--tl-pro-ink)" }) }, { k: E2("CASOS ANTERIORES", "PAST CASES"), v: String(r.antes) },
      ...(prop && cosa ? [{ k: cosa.renta ? E2("RENTA AL MES", "MONTHLY RENT") : E2("PRECIO", "PRICE"), v: cosa.precio != null ? `$${(cosa.precio / 100).toLocaleString("en-US")}` : "—" }, { k: E2("ZONA", "AREA"), v: cosa.zip ?? "—" }] : [])] },
    { type: "rows", k: E2("POR QUÉ LO REPORTAN", "WHY IT IS REPORTED"), items: cuenta.map((y) => ({ icon: MOTIVOS_GRAVES.includes(y.key) ? "warning" : "bubble", t: E2(M[y.key]!.es, M[y.key]!.en), s: y.n === 1 ? E2("1 reporte", "1 report") : E2(`${y.n} reportes`, `${y.n} reports`) })) },
  ];
  const notas = r.reportes.filter((y) => y.note);
  if (notas.length) bloques.push({ type: "rows", k: E2("LO QUE ESCRIBIERON", "WHAT THEY WROTE"), items: notas.map((y) => ({ icon: "quote", t: `«${y.note}»`, s: `${M[y.reason] ? E2(M[y.reason]!.es, M[y.reason]!.en) : E2("Otra cosa", "Something else")} · ${cuando(y.at)}` })) });
  if (cosa?.vivo) bloques.push({ type: "note", tone: "info", icon: "shield", t: E2("Sigue visible mientras decides. El dueño nunca sabe quién lo reportó ni lee estas notas: si lo ocultas, recibe tu motivo.", "It stays visible while you decide. The owner never knows who reported it or reads these notes: if you hide it, they get your reason.") });
  else bloques.push({ type: "note", tone: "warn", icon: "ban", t: `${prop ? E2("Esta propiedad ya no se ve en To’Latino.", "This property no longer shows on To’Latino.") : E2("Este negocio ya no se ve en To’Latino.", "This business no longer shows on To’Latino.")}${cosa?.razon ? ` ${E2("Motivo", "Reason")}: «${cosa.razon}».` : ""} ${E2("Cierra el caso con «Ya no está».", "Close the case with “It’s gone”.")}` });
  if (cosa?.vivo && !k.puedeOcultar) bloques.push({ type: "note", tone: "warn", icon: "lock", t: E2("Tu rol no puede ocultar negocios: si hay que ocultarlo, asígnalo a alguien que sí.", "Your role can’t hide businesses: if it must be hidden, assign it to someone who can.") });
  const acts: Acc[] = [];
  if (cosa?.vivo) {
    acts.push({ l: E2("Se queda", "It stays"), v: "action", icon: "check", onClick: () => x.setConf({ titulo: E2("¿Por qué se queda?", "Why does it stay?"), sub: E2("Quienes reportaron reciben el aviso de que lo revisamos, sin tu motivo.", "Those who reported it are told we reviewed it, without your reason."),
      plantillas: [E2("Lo comprobamos y está en orden.", "We checked it and it’s in order."), E2("El reporte no trae con qué comprobarlo.", "The report has nothing to check."), E2("El dueño ya lo corrigió.", "The owner already fixed it.")], nota: "interna", hacer: (m) => decidirRepNeg(k.id, "mantener", m) }) });
    if (k.puedeOcultar) acts.push({ l: prop ? E2("Ocultar la propiedad", "Hide the property") : E2("Ocultar el negocio", "Hide the business"), v: "danger", icon: "ban", onClick: () => x.setConf({ titulo: E2("¿Por qué se oculta?", "Why is it hidden?"),
      sub: E2("Deja de salir en To’Latino. El dueño recibe este motivo: no digas quién lo reportó. Se puede volver a mostrar desde Negocios 360°.", "It stops showing on To’Latino. The owner gets this reason: don’t say who reported it. It can be shown again from Business 360°."), peligro: true,
      plantillas: prop ? [E2("La propiedad ya no está disponible.", "The property is no longer available."), E2("Los datos o el precio no son los reales.", "The details or the price aren’t the real ones."), E2("El anuncio prefiere o excluye a personas por quiénes son.", "The listing prefers or excludes people because of who they are.")]
        : [E2("El negocio no existe en esa dirección.", "The business doesn’t exist at that address."), E2("Los datos de la página no son los reales.", "The details on the page aren’t the real ones."), E2("La página se hace pasar por otro negocio.", "The page pretends to be another business.")], elegir: elegirCausa(E2), nota: "persona", hacer: (m, c) => decidirRepNeg(k.id, "ocultar", m, c) }) });
  } else acts.push({ l: E2("Ya no está", "It’s gone"), v: "action", icon: "check", onClick: () => x.setConf({ titulo: E2("Cerrar el caso", "Close the case"), sub: E2("Quienes reportaron reciben el aviso de que ya no estaba.", "Those who reported it are told it was already gone."),
    plantillas: [E2("Ya no se ve en To’Latino.", "It no longer shows on To’Latino.")], nota: "interna", hacer: (m) => decidirRepNeg(k.id, "ya_no", m) }) });
  if (cosa) acts.push({ l: E2("Ver la página", "See the page"), v: "secondary", icon: "store", onClick: () => x.abrir(`/n/${encodeURIComponent(cosa.biz)}`) });
  return { bloques, acts };
}
