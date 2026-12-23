"use client";
/* Doctores · DO-2 (S9) · Catálogo › Seguros, por estado: qué aseguradoras puede marcar un consultorio y elegir una persona en ese estado, con sus planes públicos. Un estado donde ya
   hay ciudades y no hay seguros se dice arriba. Comparado (regla 4): Zocdoc (la compañía y luego el plan, según dónde estás) y Healthgrades (aseguradoras por zona). Diseño: los
   bloques del Panel (PanelBloques), como Permisos por estado. */
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useState, type ReactNode } from "react";
import type { SeguroAdmin } from "@/lib/admin-catalogo";
import { estadoNombre } from "@/lib/estados";
import { planAgregar, planVisible, seguroAgregar, segurosPublicos, seguroVisible } from "./acciones-seguros";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";

export function CatalogoSeguros({ filas, estados, puede, desk, setConf, setToast, historial }: { filas: SeguroAdmin[]; estados: { st: string; ciudades: number }[]; puede: boolean; desk: boolean; setConf: (c: Confirmar) => void; setToast: (t: string) => void; historial: ReactNode }) {
  const { E2 } = useE2(), en = E2("", "x") === "x", est = (k: string) => (en ? estadoNombre(k).en : estadoNombre(k).es), cols = desk ? "repeat(2,minmax(0,1fr))" : undefined;
  const [st, setSt] = useState(estados[0]?.st ?? "PA");
  const cond = !puede ? () => setToast(E2("Tu rol no edita el catálogo.", "Your role can’t edit the catalog.")) : null;
  const L = filas.filter((x) => x.st === st), pub = L.filter((x) => x.kind === "pub"), priv = L.filter((x) => x.kind === "priv"), sin = estados.filter((e) => e.ciudades > 0 && !filas.some((x) => x.st === e.st && !x.hidden));
  const nom = (x: SeguroAdmin) => (en ? x.en || x.es : x.es);
  const fila = (x: SeguroAdmin): Fila => ({ key: x.key, icon: "insurance", t: nom(x), s: `${x.hidden ? E2("Oculto · ", "Hidden · ") : ""}${x.consultorios} ${x.consultorios === 1 ? E2("consultorio lo acepta", "practice accepts it") : E2("consultorios lo aceptan", "practices accept it")} · ${x.personas} ${E2("en Mis seguros", "in My insurance")}`,
    tag: x.hidden ? E2("OCULTO", "HIDDEN") : null, tone: "danger", tgOn: !x.hidden, chev: false,
    onTg: cond ?? (x.hidden ? () => setConf({ titulo: E2(`¿Por qué vuelve ${x.es}?`, `Why is ${x.en || x.es} coming back?`), nota: "interna", hacer: (m) => seguroVisible(st, x.key, true, m) })
      : () => setConf({ titulo: E2(`Ocultar ${x.es}`, `Hide ${x.en || x.es}`), sub: E2(`Deja de salir en Tu herramienta, en las fichas y en «Tu seguro» de ${estadoNombre(st).es}. ${x.consultorios} consultorios lo tienen marcado: lo conservan y vuelve si lo muestras otra vez.`, `It stops showing in Your tool, on listings and in “Your insurance” in ${estadoNombre(st).en}. ${x.consultorios} practices have it checked: they keep it and it comes back if you show it again.`), peligro: true,
        plantillas: [E2("El seguro ya no opera en ese estado", "The insurer no longer operates in that state"), E2("Nombre equivocado o duplicado", "Wrong or duplicate name")], nota: "interna", hacer: (m) => seguroVisible(st, x.key, false, m) })) });
  const planes = (x: SeguroAdmin): Bloque[] => [
    ...(x.plans.length ? [{ type: "rows", k: E2(`PLANES DE ${x.es.toUpperCase()}`, `${(x.en || x.es).toUpperCase()} PLANS`), cols, items: x.plans.map((p): Fila => ({ key: `${x.key}:${p.key}`, icon: "insurance", t: en ? p.name.en || p.name.es : p.name.es, tag: p.hidden ? E2("OCULTO", "HIDDEN") : null, tone: "danger", tgOn: !p.hidden, chev: false, compact: true,
      onTg: cond ?? (() => setConf(p.hidden ? { titulo: E2(`¿Por qué vuelve ${p.name.es}?`, `Why is ${p.name.en || p.name.es} coming back?`), nota: "interna", hacer: (m) => planVisible(st, x.key, p.key, true, m) }
        : { titulo: E2(`Ocultar ${p.name.es}`, `Hide ${p.name.en || p.name.es}`), sub: E2("Nadie nuevo lo puede elegir. Quien ya lo guardó lo conserva.", "No one new can pick it. Whoever already saved it keeps it."), peligro: true, plantillas: [E2("El plan ya no existe en ese estado", "The plan no longer exists in that state")], nota: "interna", hacer: (m) => planVisible(st, x.key, p.key, false, m) })) })) } as Bloque] : []),
    { type: "acts", pt: "0", items: [{ l: E2(`Agregar plan de ${x.es}`, `Add a ${x.en || x.es} plan`), v: "secondary", icon: "plus", onClick: cond ?? (() => setConf({ titulo: E2(`Nuevo plan de ${x.es} en ${estadoNombre(st).es}`, `New ${x.en || x.es} plan in ${estadoNombre(st).en}`), sub: E2("Escribe el nombre como sale en la tarjeta y de dónde lo sacaste.", "Write the name as it appears on the card and where you got it."), valor: { k: E2("NOMBRE DEL PLAN", "PLAN NAME"), ini: "", max: 60 }, cta: E2("Agregar", "Add"), nota: "interna", hacer: (m, _e, v) => planAgregar(st, x.key, v, m) })) }] },
  ];
  const conPlanes = pub.filter((x) => x.key === "medicaid" || x.plans.length > 0);
  return (
    <>
      <PanelBloques bloques={[{ type: "note", tone: "info", icon: "insurance", t: E2("Los seguros que un consultorio puede marcar en «Seguros e idiomas» y que el vecino elige en «Tu seguro», en cada estado. To’Latino no guarda el historial médico de nadie: de la tarjeta del seguro solo se guardan los últimos 4.", "The insurance a practice can check in “Insurance and languages” and the neighbor picks in “Your insurance”, in each state. To’Latino doesn’t store anyone’s medical history: only the last 4 of the insurance card are kept.") },
        ...(sin.length ? [{ type: "note", tone: "warn", icon: "info", t: E2(`Sin seguros donde ya hay ciudades: ${sin.map((e) => estadoNombre(e.st).es).join(", ")}. Allí un consultorio solo puede atender sin seguro.`, `No insurance where there are cities already: ${sin.map((e) => estadoNombre(e.st).en).join(", ")}. There, a clinic can only see uninsured patients.`) } as Bloque] : []),
        ...(estados.length > 1 ? [{ type: "chips", k: E2("ESTADO", "STATE"), items: estados.map((e) => ({ l: est(e.st), v: st === e.st ? "selected" : "filter", onClick: () => setSt(e.st) })) } as Bloque] : []),
        { type: "group", k: est(st).toUpperCase() },
        ...(pub.length ? [{ type: "rows", k: E2("PÚBLICOS", "PUBLIC"), cols, items: pub.map(fila) } as Bloque, ...conPlanes.flatMap(planes)]
          : [{ type: "acts", items: [{ l: E2("Agregar Medicaid, CHIP y Medicare", "Add Medicaid, CHIP and Medicare"), v: "action", icon: "plus", onClick: cond ?? (() => setConf({ titulo: E2(`Seguros públicos de ${estadoNombre(st).es}`, `Public insurance in ${estadoNombre(st).en}`), sub: E2("Entran sin planes de Medicaid: los de ese estado se agregan después, uno por uno.", "They come in without Medicaid plans: that state’s are added next, one by one."), cta: E2("Agregar", "Add"), nota: "interna", hacer: (m) => segurosPublicos(st, m) })) }] } as Bloque]),
        ...(priv.length ? [{ type: "rows", k: E2("PRIVADOS", "PRIVATE"), cols, items: priv.map(fila) } as Bloque] : []),
        { type: "acts", pt: "0", items: [{ l: E2("Agregar compañía", "Add company"), v: "secondary", icon: "plus", onClick: cond ?? (() => setConf({ titulo: E2(`Nueva compañía en ${estadoNombre(st).es}`, `New company in ${estadoNombre(st).en}`), sub: E2("Solo las que venden seguro en ese estado. En el motivo, di dónde lo comprobaste.", "Only the ones that sell insurance in that state. In the reason, say where you checked."), valor: { k: E2("NOMBRE DE LA COMPAÑÍA", "COMPANY NAME"), ini: "", max: 60 }, cta: E2("Agregar", "Add"), nota: "interna", hacer: (m, _e, v) => seguroAgregar(st, v, m) })) }] },
        { type: "group", k: E2("HISTORIAL RECIENTE", "RECENT HISTORY") }]} />
      {historial}
    </>);
}
