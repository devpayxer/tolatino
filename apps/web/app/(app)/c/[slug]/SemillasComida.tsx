"use client";
/* C-018 · Los negocios sin reclamar que recomendó un vecino (seed_listings), al final de la primera página de Comida sin filtros: «SIN RECLAMAR · ¿Es tuyo?
   Reclámalo gratis» → Publica tu negocio. Aquí no viaja ningún contacto: el que dejó quien recomienda es solo para el equipo. */
import { FilaFree } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { contarToqueSemilla } from "@/lib/contar-toque";
import { dosIdiomas } from "@/lib/dos-idiomas";

export type Semilla = { id: string; name: string; address: string | null };
export function SemillasComida({ items, titulo, sub, sinReclamar, esTuyo, reclamalo, es }: { items: Semilla[]; titulo: string; sub: string; sinReclamar: string; esTuyo: string; reclamalo: string; es: boolean }) {
  const router = useRouter(), reclamar = dosIdiomas(es, "Reclamar", "Claim it");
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
              llamarEtiqueta={reclamar} llamarIcono="store" llamarNombre={`${reclamar} · ${x.name}`} onAbrir={() => router.push(`/publica?semilla=${x.id}`)}
              onLlamar={() => { contarToqueSemilla(x.id, "categoria"); router.push(`/publica?semilla=${x.id}`); }} />
          </div>))}
      </div>
    </div>
  );
}
