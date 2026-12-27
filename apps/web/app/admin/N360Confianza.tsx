"use client";
/* Hogar H-3 · Negocio 360 › Confianza: lo que este negocio declara, con su número y su fecha (el público no los ve), y la garantía que da. El equipo retira lo que no es cierto o lo
   devuelve, con motivo. «Verificada» solo sale de la cola Licencias. El servidor vuelve a exigir el permiso (acciones-confianza-hogar.ts). */
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import type { ConfPanel } from "@/lib/confianza";
import { garantiaDetalle, mesesTexto } from "@/lib/confianza-comun";
import { usd } from "@/lib/dinero-comun";
import { declaracionQuitar } from "./acciones-confianza-hogar";
import type { Confirmar } from "./Colas";
import { useE2 } from "./idioma-admin";

export function N360Confianza({ x, id, nombre, setConf, puede }: { x: ConfPanel; id: string; nombre: string; setConf: (c: Confirmar) => void; puede: boolean }) {
  const { E2 } = useE2(), subs = new Map(x.subs.map((s) => [s.id, s.t]));
  const quitar = (d: string, t: string, q: boolean) => setConf({ titulo: q ? E2(`Retirar «${t}» de ${nombre}`, `Remove “${t}” from ${nombre}`) : E2(`Permitir otra vez «${t}»`, `Allow “${t}” again`),
    sub: q ? E2("Deja de salir en su página y el negocio no la puede volver a declarar. Lee este motivo en su panel.", "It stops showing on its page and the business cannot declare it again. It reads this reason in its dashboard.") : E2("El negocio podrá declararla otra vez. No vuelve a salir sola.", "The business can declare it again. It does not come back on its own."),
    plantillas: q ? [E2("El documento no coincide con el negocio", "The document does not match the business"), E2("Pedimos el documento y no llegó", "We asked for the document and it did not arrive"), E2("La póliza o licencia ya no vale", "The policy or license is no longer valid")] : [E2("Mandó el documento y está en regla", "They sent the document and it is in order")],
    peligro: q, cta: q ? E2("Retirar", "Remove") : E2("Permitir", "Allow"), nota: "persona", hacer: (m) => declaracionQuitar(id, d, q, m) });
  const B: Bloque[] = [
    { type: "rows", k: E2("GARANTÍA DEL TRABAJO", "WORK WARRANTY"), items: x.garantias.length ? x.garantias.map((g): Fila => ({ key: `g:${g.sub ?? ""}`, icon: "shield", chev: false, compact: true,
      t: g.sub ? E2(subs.get(g.sub)?.es ?? g.sub, subs.get(g.sub)?.en ?? g.sub) : E2("Todo lo que hace", "Everything it does"), s: `${E2(mesesTexto(g.meses).es, mesesTexto(g.meses).en)}${g.meses ? ` · ${E2(garantiaDetalle(g).es, garantiaDetalle(g).en)}` : ""}` }))
      : [{ key: "g0", icon: "shield", t: E2("Sin escribir", "Not written"), s: E2("Su página no dice nada de garantía", "Its page says nothing about warranty"), chev: false, compact: true }] },
    { type: "rows", k: E2("LO QUE DECLARA", "WHAT IT DECLARES"), items: x.clases.map((k): Fila => {
      const d = k.d, t = E2(k.t.es, k.t.en), dato = d ? [d.numero, d.monto ? usd(d.monto) : null, d.vence ? E2(`vence ${d.vence}`, `expires ${d.vence}`) : null].filter(Boolean).join(" · ") : "";
      return { key: k.clase, icon: "law", t, chev: false, compact: true, s: d?.status === "removed" ? E2(`Motivo: ${d.motivo}`, `Reason: ${d.motivo}`) : dato || (d ? E2("Sin número ni fecha", "No number or date") : E2("No sale en su página", "Not on its page")),
        tag: k.verificada ? E2("VERIFICADA", "VERIFIED") : d?.status === "removed" ? E2("RETIRADA", "REMOVED") : d?.vencida ? E2("VENCIDA", "EXPIRED") : d ? E2("DECLARADA", "DECLARED") : E2("SIN DECLARAR", "NOT DECLARED"),
        tone: k.verificada ? "signal" : d?.status === "removed" || d?.vencida ? "danger" : d ? "action" : "neutral",
        acts: puede && d ? [{ l: d.status === "removed" ? E2("Permitir otra vez", "Allow again") : E2("Retirar", "Remove"), v: "secondary", onClick: () => quitar(d.id, t, d.status !== "removed") }] : undefined };
    }) },
  ];
  return <PanelBloques bloques={B} />;
}
