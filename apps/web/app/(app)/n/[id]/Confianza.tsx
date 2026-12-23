"use client";
/* Hogar H-3 · La tarjeta de confianza de la ficha: la MISMA tarjeta «puede hacerlo por ley» (mismo sitio y diseño), con lo que hay de este negocio. Una línea por dato y su palabra:
   verificado, o «declarado por el negocio». Lo que no se ha declarado no sale (regla de la ficha: un dato que falta se omite); sin nada, no hay tarjeta. */
import { Icon } from "@tolatino/ui";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { estadoTexto, garantiaDetalle, mesesTexto, type ConfPublica, type Garantia } from "@/lib/confianza-comun";

export function TarjetaConfianza({ conf, garantia, es }: { conf: ConfPublica[]; garantia: Garantia | null; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), bi = (x: { es: string; en: string }) => (es ? x.es : x.en || x.es);
  const L = conf.filter((x) => x.estado !== "sin").sort((a, b) => Number(b.estado === "verificada") - Number(a.estado === "verificada")), ver = L.some((x) => x.estado === "verificada");
  if (!L.length && !garantia) return null;
  return (
    <div data-screen-label="Resumen · confianza" className="flex items-start gap-3 rounded-[17px] border border-line bg-white px-3.5 py-[13px]">
      <span className="grid size-[42px] flex-none place-items-center rounded-xl bg-ink"><Icon name={ver ? "verified" : "shield"} size={20} color="var(--tl-white)" /></span>
      <span className="min-w-0 flex-1"><span className="block font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{E2("CONFIANZA", "TRUST")}</span>
        {garantia && <><span className="mt-1 block text-[14px] font-bold leading-[1.3]">{garantia.meses ? E2(`Garantía del trabajo: ${mesesTexto(garantia.meses).es}`, `Work warranty: ${mesesTexto(garantia.meses).en}`) : E2("Trabaja sin garantía", "No work warranty")}</span>
          {garantia.meses ? <span className="mt-0.5 block text-[12px] font-medium leading-[1.45] text-ink/60">{bi(garantiaDetalle(garantia))}</span> : null}</>}
        {L.map((x) => <span key={x.clase} className="mt-1 block text-[12.5px] font-semibold leading-[1.45]">{bi(x.t)}<span className={x.estado === "verificada" ? "text-open-text" : "text-ink/60"}>{` · ${bi(estadoTexto(x))}`}</span></span>)}
      </span>
    </div>
  );
}
