"use client";
import { Chip, Icon } from "@tolatino/ui";
import { FILTROS_DIETA, NOMBRES } from "@/lib/dieta";
import { dosIdiomas } from "@/lib/dos-idiomas";

/* C-6, pieza 3 · La caja para buscar dentro del menú y sus filtros de dieta (solo los que algún plato de ESTE menú cumple). La misma caja de Buscar (buscar/Buscar.tsx).
   Con un filtro puesto se dice qué significa: solo sale lo que el negocio declaró. Comparado: Uber Eats y DoorDash (buscar en el local). */
export type BuscaMn = { q: string; onQ: (v: string) => void; filtros: string[]; ofrece: string[]; onFiltro: (id: string) => void; n: number | null; onLimpiar: () => void };
export function BuscaMenu({ b, es, className = "" }: { b: BuscaMn; es: boolean; className?: string }) {
  const E2 = (a: string, z: string) => dosIdiomas(es, a, z);
  return (
    <div data-busca-menu="" className={className}>
      {/* El campo ES la caja entera: el contorno de foco del sistema (globals.css) la rodea, sin un rectángulo dentro ni excepción. */}
      <div className="relative">
        <span className="pointer-events-none absolute left-[14.5px] top-[15px]"><Icon name="search" size={18} color="rgba(11,14,18,.6)" /></span>
        <input value={b.q} onChange={(e) => b.onQ(e.target.value.slice(0, 60))} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} enterKeyHint="search" autoComplete="off"
          placeholder={E2("Busca en el menú", "Search the menu")} aria-label={E2("Busca en el menú", "Search the menu")}
          className="box-border h-12 w-full min-w-0 rounded-[14px] border-none bg-paper py-0 pl-[41px] pr-12 text-[15px] font-semibold text-ink placeholder:text-ink/60 focus:bg-white" />
        {b.q && <button type="button" aria-label={E2("Borrar", "Clear")} onClick={() => b.onQ("")} className="absolute right-0.5 top-0.5 grid size-11 place-items-center"><span className="grid size-[30px] place-items-center rounded-full bg-ink/[.07]"><Icon name="close" size={13} strokeWidth={2.2} /></span></button>}
      </div>
      {b.ofrece.length > 0 && (
        <div className="hs mt-2.5 flex gap-2 overflow-x-auto">
          {FILTROS_DIETA.filter((f) => b.ofrece.includes(f.id)).map((f) => { const n = NOMBRES[f.clave][f.v], on = b.filtros.includes(f.id); return <span key={f.id} data-dieta={f.id} className="flex flex-none"><Chip variant={on ? "selected" : "filter"} onClick={() => b.onFiltro(f.id)}>{E2(n.es, n.en)}</Chip></span>; })}
        </div>
      )}
      {b.filtros.length > 0 && <div data-dieta-nota="" className="mt-2 text-pretty text-[11.5px] leading-[1.45] text-ink/60">{E2("Solo sale lo que el negocio declaró. Si tienes una alergia, pregúntale antes de pedir.", "Only what the business declared is shown. If you have an allergy, ask before ordering.")}</div>}
      <div role="status" className="sr-only">{b.n === null ? "" : E2(`${b.n} ${b.n === 1 ? "plato" : "platos"}`, `${b.n} ${b.n === 1 ? "dish" : "dishes"}`)}</div>
      {b.n === 0 && (
        <div data-busca-nada="" className="py-8 text-center">
          <div className="text-[14px] font-bold">{E2("Nada de este menú coincide", "Nothing on this menu matches")}</div>
          <button type="button" onClick={b.onLimpiar} className="mt-1 inline-flex min-h-11 items-center text-[13px] font-bold text-action">{E2("Ver el menú entero", "See the whole menu")}</button>
        </div>
      )}
    </div>
  );
}
