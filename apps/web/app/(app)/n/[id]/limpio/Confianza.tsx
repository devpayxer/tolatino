"use client";
/* 30 dic (MG) · Hogar: la garantía y lo que el negocio declaró o To'Latino verificó, una línea por dato (lo mismo que TarjetaConfianza). */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { estadoTexto, garantiaDetalle, mesesTexto, type ConfPublica, type Garantia } from "@/lib/confianza-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";

export function Confianza({ conf: { l, garantia: g }, es }: { conf: { l: ConfPublica[]; garantia: Garantia | null }; es: boolean }) {
  const bi = (x: { es: string; en: string }) => (es ? x.es : x.en || x.es), E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = l.filter((x) => x.estado !== "sin").sort((a, b) => Number(b.estado === "verificada") - Number(a.estado === "verificada"));
  if (!L.length && !g) return null;
  return <div className="lcn-datos" data-screen-label="Resumen · confianza" style={{ alignItems: "flex-start" }}><span className="lcn-cir"><Ic n="escu" /></span><span>
    {g ? <><b>{g.meses ? E2(`Garantía del trabajo: ${mesesTexto(g.meses).es}`, `Work warranty: ${mesesTexto(g.meses).en}`) : E2("Trabaja sin garantía", "No work warranty")}</b>{g.meses ? <small>{bi(garantiaDetalle(g))}</small> : null}</> : null}
    {L.map((x) => <span key={x.clase} style={{ display: "block", marginTop: 4 }}>{bi(x.t)}, <span className={x.estado === "verificada" ? "lc-abi" : "lc-gris"}>{bi(estadoTexto(x))}</span></span>)}</span></div>;
}
