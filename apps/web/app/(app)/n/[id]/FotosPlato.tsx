"use client";
import { useRef, useState } from "react";
import { fotoFondo } from "@tolatino/ui";
import { dosIdiomas } from "@/lib/dos-idiomas";

/* C-6, pieza 3 · Las fotos de un plato (hasta 5) en la cabecera de su hoja: se pasan con el dedo, con las teclas o tocando su punto. Con una sola, queda como siempre: esta pieza no se
   usa. Solo la primera se carga al abrir; las demás, al deslizar. Comparado: DoorDash y Uber Eats (fotos del plato deslizables, con puntos). */
export function FotosPlato({ fotos, alto, es, nombre }: { fotos: string[]; alto: number; es: boolean; nombre: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [i, setI] = useState(0), [visto, setVisto] = useState(1), tira = useRef<HTMLDivElement>(null);
  const ir = (k: number) => tira.current?.scrollTo({ left: k * tira.current.clientWidth, behavior: "smooth" });
  return (
    <div data-fotos-plato={fotos.length} role="group" aria-roledescription={E2("galería", "carousel")} aria-label={E2(`Fotos de ${nombre}`, `Photos of ${nombre}`)}>
      <div ref={tira} tabIndex={0} className="hs flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain" style={{ height: alto }}
        onPointerDown={() => setVisto(fotos.length)} onFocus={() => setVisto(fotos.length)}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setVisto(fotos.length); ir(Math.min(fotos.length - 1, Math.max(0, i + (e.key === "ArrowRight" ? 1 : -1)))); } }}
        onScroll={(e) => { const x = e.currentTarget, k = Math.round(x.scrollLeft / Math.max(1, x.clientWidth)); setVisto(fotos.length); if (k !== i) setI(k); }}>
        {fotos.map((f, k) => <div key={f} role="img" aria-label={`${nombre} · ${k + 1} / ${fotos.length}`} className="h-full w-full flex-none snap-start bg-photo-bg bg-cover bg-center" style={k < visto ? { backgroundImage: fotoFondo(f, 540) } : undefined} />)}
      </div>
      <div className="absolute inset-x-0 bottom-1 flex justify-center">
        {fotos.map((f, k) => (
          <button key={f} type="button" aria-label={E2(`Foto ${k + 1} de ${fotos.length}`, `Photo ${k + 1} of ${fotos.length}`)} aria-current={k === i} onClick={() => { setVisto(fotos.length); ir(k); }} className="grid h-11 w-6 place-items-center">
            <span className={`h-1.5 rounded-full shadow-[0_0_3px_rgba(11,14,18,.5)] transition-all ${k === i ? "w-4 bg-white" : "w-1.5 bg-white/70"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
