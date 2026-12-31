"use client";
/* C-018 · Los negocios sin reclamar que recomendó un vecino (seed_listings), al final de la primera página de Comida sin filtros: «SIN RECLAMAR · ¿Es tuyo?
   Reclámalo gratis» → Publica tu negocio. Mismos toques que en las otras categorías (Categoria.tsx). */
import { FilaFree } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { contarToqueSemilla } from "@/lib/contar-toque";

export type Semilla = { id: string; name: string; address: string | null; phone: string | null };
export function SemillasComida({ items, titulo, sub, sinReclamar, esTuyo, reclamalo, llamar }: { items: Semilla[]; titulo: string; sub: string; sinReclamar: string; esTuyo: string; reclamalo: string; llamar: string }) {
  const router = useRouter();
  if (!items.length) return null;
  return (
    <div data-semillas="" className="flex flex-col gap-3 pt-2">
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="font-display text-[20px] font-extrabold tracking-[-0.035em]">{titulo}</span>
        <span className="font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{sub}</span>
      </div>
      <div className="tl-fila-rejilla">
        {items.map((x) => (
          <div key={x.id} className="grid">
            <FilaFree nombre={x.name} dato={`${sinReclamar}${x.address ? ` · ${x.address.toUpperCase()}` : ""}`} calificacion={esTuyo} resenas={0} calificacionNota={reclamalo}
              llamarEtiqueta={llamar} llamarNombre={`${llamar} · ${x.name}`} onAbrir={() => router.push(`/publica?semilla=${x.id}`)}
              onLlamar={() => { if (x.phone) { contarToqueSemilla(x.id, "categoria"); location.href = `tel:${x.phone}`; } else router.push(`/publica?semilla=${x.id}`); }} />
          </div>))}
      </div>
    </div>
  );
}
