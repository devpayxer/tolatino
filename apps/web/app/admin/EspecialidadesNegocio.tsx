"use client";
/* A6 · Super Admin › Negocio › «Cambiar especialidades». El selector: la lista ordenada del negocio (la primera es la principal y da el rótulo),
   buscar por nombre dentro de su categoría y marcar. Muestra, por especialidad, si tiene experiencia propia (perfil) y cuántos servicios del negocio
   están ligados a ella. El borrador vive en N360 (se conserva al pasar por la hoja del motivo); el servidor valida y audita. Todo con bloques del Panel. */
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import type { Opcion } from "@/lib/admin-especialidades";
import { useE2 } from "./idioma-admin";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const A = UI as unknown as Record<"AdminList" | "AdminNote", ComponentType<any>>;
export type Esp = { actuales: string[]; opciones: Opcion[]; tope: number };
const sinTilde = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function EspecialidadesNegocio({ esp, sel, setSel, q, setQ, onSeguir, onBack }: {
  esp: Esp; sel: string[]; setSel: (s: string[]) => void; q: string; setQ: (q: string) => void; onSeguir: () => void; onBack: () => void;
}) {
  const { E2 } = useE2(), en = E2("", "x") === "x";
  const por = new Map(esp.opciones.map((o) => [o.id, o]));
  const nom = (o: Opcion) => (en ? o.en : o.es);
  const dato = (o: Opcion) => [o.perfil ? E2("Con experiencia propia", "Has its own experience") : E2("Sin experiencia propia", "No own experience"),
    o.servicios === 1 ? E2("1 servicio ligado", "1 linked service") : E2(`${o.servicios} servicios ligados`, `${o.servicios} linked services`), ...(o.encendida ? [] : [E2("apagada", "turned off")])].join(" · ");
  const lleno = sel.length >= esp.tope, igual = sel.join(",") === esp.actuales.join(",");
  const mover = (id: string) => setSel([id, ...sel.filter((x) => x !== id)]);
  const filtro = sinTilde(q.trim());
  const libres = esp.opciones.filter((o) => o.encendida && !sel.includes(o.id) && (!filtro || sinTilde(o.es).includes(filtro) || sinTilde(o.en).includes(filtro)));
  const elegidas = sel.map((id) => por.get(id)).filter((o): o is Opcion => !!o);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PanelBloques bloques={[{ type: "head", t: E2("Cambiar especialidades", "Change specialties"), s: E2(`De 1 a ${esp.tope}. La primera es la principal.`, `From 1 to ${esp.tope}. The first one is the main one.`), eye: E2("NEGOCIO · ESPECIALIDADES", "BUSINESS · SPECIALTIES"), onBack } as Bloque]} />
      <A.AdminNote tone="info" icon="grid">{E2("La especialidad decide los servicios sugeridos y el flujo del negocio. Los servicios que ya tiene no se borran ni se tocan, aunque quites la especialidad a la que están ligados.",
        "The specialty decides the suggested services and the business flow. Services it already has are not deleted or touched, even if you remove the specialty they are linked to.")}</A.AdminNote>
      <PanelBloques bloques={[{ type: "group", k: E2(`DEL NEGOCIO · ${sel.length} DE ${esp.tope}`, `ON THE BUSINESS · ${sel.length} OF ${esp.tope}`), first: true } as Bloque]} />
      <A.AdminList rows={elegidas.map((o, i) => ({
        icon: "grid", title: nom(o), sub: dato(o), tag: i === 0 ? E2("PRINCIPAL", "MAIN") : undefined, tone: "action",
        actions: [...(i > 0 ? [{ label: E2("Hacer principal", "Make main"), variant: "secondary", onClick: () => mover(o.id) }] : []),
          { label: E2("Quitar", "Remove"), variant: "secondary", onClick: () => setSel(sel.filter((x) => x !== o.id)) }],
      }))} />
      {!sel.length ? <A.AdminNote tone="warn" icon="alert">{E2("Deja al menos una especialidad.", "Keep at least one specialty.")}</A.AdminNote> : null}
      <PanelBloques bloques={[{ type: "group", k: E2("DE SU CATEGORÍA", "IN ITS CATEGORY") } as Bloque,
        { type: "search", val: q, ph: E2("Buscar especialidad", "Search specialty"), onChange: setQ, onClear: () => setQ("") } as Bloque]} />
      {lleno ? <A.AdminNote tone="info" icon="lock">{E2(`Ya tiene ${esp.tope}: quita una para agregar otra.`, `It already has ${esp.tope}: remove one to add another.`)}</A.AdminNote> : null}
      {libres.length ? <A.AdminList rows={libres.map((o) => ({ icon: "plus", title: nom(o), sub: dato(o), actions: lleno ? undefined : [{ label: E2("Agregar", "Add"), variant: "secondary", onClick: () => setSel([...sel, o.id]) }] }))} />
        : <A.AdminNote tone="info" icon="search">{E2("Ninguna coincide.", "No match.")}</A.AdminNote>}
      <PanelBloques bloques={[{ type: "acts", items: [{ l: E2("Continuar", "Continue"), icon: "check", off: !sel.length || igual, onClick: onSeguir }, { l: E2("Cancelar", "Cancel"), v: "ghost", onClick: onBack }] } as Bloque]} />
    </div>);
}
