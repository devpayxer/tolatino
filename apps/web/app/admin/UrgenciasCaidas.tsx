"use client";
/* 24 dic · Super Admin › Colas › Urgencias: lo que necesita a una persona del equipo, de Hogar y de grúa. Negocios en pausa o que piden revisión (se quita con un motivo, que queda en el
   registro) y los «no ha llegado nadie» con los dos lados. Sin persona, dirección ni nota de quien pidió (lib/urgencia-reclamo.ts › caidasAdmin). */
import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { conRed } from "@/lib/con-red";
import { refrescar } from "@/lib/nativo/senal";
import type { CaidasAdmin } from "@/lib/urgencia-reclamo";
import { fechaEn } from "@/lib/zona";
import { urgenciaQuitarPausa } from "./acciones-urgencias-adm";
import { useE2 } from "./idioma-admin";

/* Devuelve los bloques: van arriba, bajo el título de Colas › Urgencias (ColasUrgencias.tsx), porque esto espera a una persona. */
export function useCaidas(d: CaidasAdmin | null, nombres: Record<string, string>): Bloque[] {
  const router = useRouter(), { E2 } = useE2(), en = E2("", "x") === "x";
  const [motivos, setMotivos] = useState<Record<string, string>>({}), [aviso, setAviso] = useState<string | null>(null), [pendiente, va] = useTransition();
  if (!d || (!d.negocios.length && !d.nadie.length)) return [];
  const ciu = (id: string) => nombres[id] ?? id.toUpperCase();
  const quitar = (id: string) => va(async () => { const r = await conRed(() => urgenciaQuitarPausa(id, motivos[id] ?? "")); setAviso(r.ok ? E2("Pausa quitada. Se le avisó.", "Pause lifted. They were told.") : en ? r.msg.en : r.msg.es); if (r.ok) refrescar(router); });
  const B: Bloque[] = [{ type: "group", first: true, k: E2("PARA REVISAR · HOGAR Y GRÚA", "TO REVIEW · HOME AND TOW") }];
  if (aviso) B.push({ type: "note", tone: "info", t: aviso });
  for (const n of d.negocios) {
    B.push({ type: "rows", items: [{ key: n.id, icon: "store", t: n.nombre, chev: false, s: `${ciu(n.ciudad)} · ${E2(`dejó ${n.n} en 24 horas`, `dropped ${n.n} in 24 hours`)}`, tag: n.pide ? E2("PIDE REVISIÓN", "ASKS FOR REVIEW") : E2("EN PAUSA", "PAUSED"), tone: n.pide ? "action" : "danger" }] });
    if (n.suyo) B.push({ type: "note", tone: "info", icon: "lock", t: E2("Es un negocio tuyo: lo mira otra persona del equipo.", "This is your business: another team member reviews it.") });
    else B.push({ type: "field", k: E2("MOTIVO PARA QUITAR LA PAUSA · QUEDA EN EL REGISTRO", "REASON TO LIFT THE PAUSE · GOES IN THE LOG"), val: motivos[n.id] ?? "", onChange: (v) => setMotivos((m) => ({ ...m, [n.id]: v.slice(0, 300) })) },
      { type: "acts", items: [{ l: E2("Quitar la pausa", "Lift the pause"), v: "secondary", icon: "check", off: pendiente || (motivos[n.id] ?? "").trim().length < 4, onClick: () => quitar(n.id) }] });
  }
  for (const x of d.nadie) {
    const repite = [x.delNegocio > 1 ? E2(`El negocio lleva ${x.delNegocio} así en 90 días.`, `This business has ${x.delNegocio} of these in 90 days.`) : "", x.deLaPersona > 1 ? E2(`La misma persona lleva ${x.deLaPersona} así en 90 días.`, `The same person has ${x.deLaPersona} of these in 90 days.`) : ""].filter(Boolean).join(" ");
    B.push({ type: "rows", items: [{ key: `${x.numero}${x.at}`, icon: "warning", t: `${x.numero} · ${x.negocio}`, chev: false, s: `${ciu(x.ciudad)} · ${fechaEn(x.at, !en, x.tz, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`, tag: repite ? E2("SE REPITE", "REPEATS") : null, tone: "danger" }] },
      { type: "note", tone: "info", icon: "users", t: E2("La persona: «no ha llegado nadie», y buscó a otro.", "The person: “nobody has arrived”, and found someone else.") },
      { type: "note", tone: x.contestada ? "ink" : "info", icon: "store", t: x.contestada ? E2(`El negocio contestó con su foto.${x.nota ? ` «${x.nota}»` : ""}`, `The business answered with a photo.${x.nota ? ` “${x.nota}”` : ""}`) : E2("El negocio marcó «Llegué» y no ha contestado.", "The business marked “I arrived” and has not answered.") });
    if (x.foto) B.push({ type: "photos", k: E2("FOTO DEL LUGAR · LA SUBIÓ EL NEGOCIO", "PHOTO OF THE PLACE · UPLOADED BY THE BUSINESS"), cols: 3, items: [{ key: x.foto, bg: `url(${x.foto})`, onClick: () => window.open(x.foto!, "_blank", "noopener") }] });
    if (repite) B.push({ type: "note", tone: "warn", icon: "warning", t: repite });
  }
  return B;
}
