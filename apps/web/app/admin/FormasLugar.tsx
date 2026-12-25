"use client";
/* Carril PAÍS, paquete E (decisión DI) · Super Admin › Sistema › Flags › «Por estado y ciudad»: las formas de vender que se abren o se cierran por lugar (lib/formas-lugar.ts). Cada una
   se abre con sus lugares: el estado entero y sus ciudades; una ciudad sin decisión propia sigue la de su estado. Cambiar pide motivo y queda en la auditoría; cerrar detiene solo lo
   nuevo. Compuesto con PanelBloques y ConfirmarMotivo, como los flags. */
import { refrescar } from "@/lib/nativo/senal";
import { FORMA_NOMBRE, type Forma } from "@/lib/formas-lugar-comun";
import type { FormaAdm, LugarForma } from "@/lib/formas-lugar-admin";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formaLugarGuardar } from "./acciones-sistema";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { cuandoL, par, type L } from "./TextosComun";

export function FormasLugar({ formas, l, editar, todas }: { formas: FormaAdm[]; l: L; editar: boolean; todas: boolean }) {
  const { E2 } = par(l), cuando = cuandoL(l), router = useRouter(), w = useAncho(), desk = w >= 1024;
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast(), [sel, setSel] = useState<Forma | null>(null);
  const nom = (f: Forma) => E2(FORMA_NOMBRE[f].es, FORMA_NOMBRE[f].en);
  const cambiar = (f: Forma, x: LugarForma) => setConf({
    titulo: x.abierta ? E2(`Cerrar «${nom(f)}» en ${x.nombre}`, `Close “${nom(f)}” in ${x.nombre}`) : E2(`Abrir «${nom(f)}» en ${x.nombre}`, `Open “${nom(f)}” in ${x.nombre}`), cta: x.abierta ? E2("Cerrar", "Close") : E2("Abrir", "Open"),
    sub: x.abierta ? E2("Nadie puede empezar nada nuevo ahí. Lo que ya está en curso termina igual, con su dinero.", "Nobody can start anything new there. What is already in progress finishes as usual, with its money.")
      : E2("Los negocios de ese lugar la pueden ofrecer desde ahora. Ábrela solo con la revisión legal hecha.", "Businesses there can offer it from now on. Open it only once the legal review is done."),
    plantillas: x.abierta ? [E2("La ley de este lugar cambió.", "The law in this place changed."), E2("Espera la revisión del abogado.", "Waiting for the lawyer’s review.")] : [E2("El abogado la revisó para este lugar.", "The lawyer reviewed it for this place.")],
    nota: "interna", hacer: async (m) => { const r = await formaLugarGuardar({ forma: f, estado: x.estado, ciudad: x.ciudad, abierta: !x.abierta, previo: x.abierta }, m); return { ok: r.ok, mensaje: E2(r.msg.es, r.msg.en) }; },
  });
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo c={conf} desk={desk} onBack={() => setConf(null)} onDone={(r) => { setToast(r.mensaje ?? E2("Listo.", "Done.")); setConf(null); refrescar(router); }} />
      <Toast t={toast} desk={desk} />
    </div>);
  const F = formas.find((x) => x.forma === sel);
  const bloques: Bloque[] = F ? [
    { type: "head", eye: E2("FLAGS · POR ESTADO Y CIUDAD", "FLAGS · BY STATE AND CITY"), t: nom(F.forma), s: E2(FORMA_NOMBRE[F.forma].nota.es, FORMA_NOMBRE[F.forma].nota.en), onBack: () => setSel(null), h1: desk ? 26 : 22 },
    { type: "rows", items: F.lugares.map((x) => {
      const puede = editar && (todas || !!x.ciudad);
      return { key: `${x.estado}:${x.ciudad ?? ""}`, icon: x.ciudad ? "pin" : "globe", t: x.ciudad ? x.nombre : E2(`Todo ${x.nombre}`, `All of ${x.nombre}`),
        s: x.propia ? [x.motivo, x.por, x.at ? cuando(x.at) : null].filter(Boolean).join(" · ") : x.ciudad ? E2("Sigue la de su estado.", "Follows its state.") : E2("Sin decisión: cerrada.", "No decision yet: closed."),
        tag: x.abierta ? E2("ABIERTA", "OPEN") : E2("CERRADA", "CLOSED"), tone: x.abierta ? "signal" as const : "neutral" as const, tgOn: puede ? x.abierta : undefined, onTg: puede ? () => cambiar(F.forma, x) : undefined };
    }) },
  ] : [
    { type: "head", eye: E2("FLAGS", "FLAGS"), t: E2("Por estado y ciudad", "By state and city"), h1: desk ? 22 : 18,
      s: E2("Formas de vender que dependen de la ley de cada lugar. Manda el estado del negocio; un estado sin decisión está cerrado.", "Ways of selling that depend on each place’s law. The business’s state decides; a state with no decision is closed.") },
    { type: "rows", items: formas.map((f) => {
      const n = f.lugares.filter((x) => x.ciudad), a = n.filter((x) => x.abierta).length;
      return { key: f.forma, icon: "bolt", t: nom(f.forma), s: E2(FORMA_NOMBRE[f.forma].nota.es, FORMA_NOMBRE[f.forma].nota.en), tag: a === n.length ? E2("EN TODAS", "ALL CITIES") : a ? E2(`EN ${a} DE ${n.length}`, `IN ${a} OF ${n.length}`) : E2("CERRADA", "CLOSED"),
        tone: a === n.length ? "signal" as const : a ? "action" as const : "neutral" as const, chev: true, onClick: () => setSel(f.forma) };
    }) },
  ];
  return <div data-formas-lugar style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={bloques} h1={desk ? 22 : 18} /><Toast t={toast} desk={desk} /></div>;
}
