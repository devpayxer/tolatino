"use client";
/* 7b · Usuarios 360° › Soporte y Negocios 360° › Soporte: los casos con To'Latino (número, tema, estado, cuándo) que llevan a su ficha en
   Super Admin › Soporte. Solo quien ve Soporte (sop:ver) recibe la pestaña. */
import { fechaCasa } from "@/lib/zona";
import { PanelBloques } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { ESTADO_EQUIPO, TEMAS, type Tema } from "@/lib/soporte-comun";
import { useE2 } from "./idioma-admin";

export type CasoSop = { num: string; tema: Tema | null; status: string; priority: string; at: string; reservado?: boolean };
const fecha = (iso: string, loc = "es-US") => fechaCasa(iso, loc !== "en-US", { day: "numeric", month: "short", year: "numeric" }).replace(/\./g, "");

export function SoporteDe360({ casos, vacio }: { casos: CasoSop[]; vacio: string }) {
  const router = useRouter(), { E2 } = useE2(), loc = (E2("", "x") === "x" ? "en-US" : "es-US");
  return <PanelBloques bloques={casos.length ? [{ type: "rows", k: `${E2("CASOS DE SOPORTE", "SUPPORT CASES")} · ${casos.length}`, items: casos.map((c, i) => ({
    key: c.num || `r${i}`, icon: c.reservado ? "lock" : "chat", t: c.reservado || !c.tema ? E2("Reservado", "Private") : `${c.num} · ${((t) => (t ? E2(t.es, t.en) : c.tema))(TEMAS[c.tema]?.corto)}`, m: `${((x) => (x ? E2(x.es, x.en) : c.status))(ESTADO_EQUIPO[c.status]).toUpperCase()} · ${fecha(c.at, loc).toUpperCase()}`,
    tag: c.priority === "alta" ? E2("ALTA", "HIGH") : null, tone: "danger", chev: !c.reservado, onClick: c.reservado ? undefined : () => router.push(`/admin/soporte?caso=${c.num}`) })) }]
    : [{ type: "note", tone: "info", icon: "chat", t: vacio }]} />;
}
