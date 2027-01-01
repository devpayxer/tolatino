"use client";
import { volverA } from "@/lib/volver-atras";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import type { Renglones } from "@/lib/mayoreo-factura";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<"Icon" | "Button", ComponentType<any>>;

export function Factura({ r, es, volver, pdf }: { r: Renglones; es: boolean; volver: string; pdf: string }) {
  const router = useRouter();
  return (
    <div data-pantalla="APP-NEG-MAY-FACTURA" className="min-h-dvh bg-paper px-4 pb-[60px] pt-4 lg:pt-6">
      <div className="mx-auto flex max-w-[640px] flex-col gap-3">
        <button type="button" onClick={() => volverA(router, volver)} className="inline-flex min-h-11 items-center gap-2 self-start text-[13px] font-bold"><Icon name="chevronLeft" size={16} strokeWidth={2} />{es ? "Volver al pedido" : "Back to the order"}</button>
        <div className="rounded-[18px] border border-ink/[.08] bg-white p-5" data-factura>
          <div className="font-display text-[22px] font-extrabold leading-[1.2] tracking-[-0.03em]">{r.titulo}</div>
          {r.partes.map((p) => (
            <div key={p.t} className="mt-4 border-t border-ink/[.08] pt-3">
              <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{p.t.toUpperCase()}</div>
              {p.L.map((l, i) => <div key={i} className="mt-1 break-words text-[13px] font-medium leading-[1.5]">{l}</div>)}
            </div>))}
        </div>
        <div className="flex"><Button block icon="folder" onClick={() => { window.open(pdf, "_blank", "noopener"); }}>{es ? "Abrir PDF" : "Open PDF"}</Button></div>
      </div>
    </div>
  );
}
