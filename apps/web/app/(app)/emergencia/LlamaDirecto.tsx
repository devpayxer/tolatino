"use client";
/* «LLAMA DIRECTO»: a quién llamar cuando la urgencia no salió (ningún Pro llega, nadie aceptó o el tope del día). La fila es la de la lista de una
   urgencia (pre/[num]/Solicitud.tsx): foto, nombre, una línea de dato y el teléfono escrito (desde la computadora se marca a mano). Llama la persona: al negocio no se le manda nada. */
import * as UI from "@tolatino/ui";
import { fotoFondo } from "@tolatino/ui";
import type { ComponentType } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ParaLlamar } from "@/lib/solicitudes";
import { telBonito } from "@/lib/tel-bonito";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button } = UI as unknown as Record<"Icon" | "Button", ComponentType<any>>;

export function FilaLlamar({ n, dato }: { n: { id: string; nombre: string; foto: string | null; telefono: string | null }; dato: string }) {
  return (
    <a href={n.telefono ? `tel:${n.telefono}` : `/n/${n.id}`} data-llamar={n.id} className="flex items-center gap-3 rounded-[14px] border border-ink/[.08] px-3 py-2.5">
      <span className="h-10 w-10 flex-none rounded-xl bg-photo-bg" style={n.foto ? { backgroundImage: fotoFondo(n.foto, 40), backgroundSize: "cover", backgroundPosition: "center" } : {}} />
      <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-bold">{n.nombre}</span>
        <span className="mt-0.5 block font-mono text-[9.5px] font-semibold text-ink/60">{dato}</span>
        {n.telefono && <span className="mt-0.5 block text-[13px] font-bold tabular-nums text-ink/75">{telBonito(n.telefono)}</span>}</span>
      <Icon name={n.telefono ? "phone" : "chevronRight"} size={15} color="rgba(11,14,18,.35)" /></a>
  );
}
/* Los de la lista nueva (ParaLlamar): dicen que atienden 24/7 y a cuántas millas quedan; el precio lo dice el negocio por teléfono. */
export const filasLlamar = (L: ParaLlamar[], es: boolean) => L.map((x) => (
  <FilaLlamar key={x.id} n={x} dato={x.millas < 1 ? dosIdiomas(es, "ATIENDE 24/7 · A MENOS DE 1 MI", "ON CALL 24/7 · UNDER 1 MI") : dosIdiomas(es, `ATIENDE 24/7 · A ${x.millas} MI`, `ON CALL 24/7 · ${x.millas} MI`)} />));

export function LlamaDirecto({ L, es }: { L: ParaLlamar[]; es: boolean }) {
  if (!L.length) return null;
  return (
    <div data-screen-label="Emergencia · llama directo" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
      <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{dosIdiomas(es, "LLAMA DIRECTO", "CALL DIRECTLY")}</div>
      <div className="mt-1.5 text-[12px] font-medium leading-[1.5] text-ink/60">{dosIdiomas(es, "Atienden 24/7 y llegan hasta ahí. No les mandamos nada: llama tú y pregunta el precio y cuánto tardan.", "On call 24/7 and they reach you there. We send them nothing: call and ask for the price and how long they take.")}</div>
      <div className="mt-2.5 flex flex-col gap-2">{filasLlamar(L, es)}</div>
    </div>
  );
}

/* La barra de abajo cuando ningún Pro llega y hay a quién llamar: en el teléfono la lista queda fuera de la vista, así que el botón lleva a ella (el de pedir no serviría). */
export function BarraLlamar({ t, es }: { t: string; es: boolean }) {
  const ver = () => document.querySelector('[data-screen-label="Emergencia · llama directo"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
  return (
    <div data-pieza="barra-llamar" className="flex flex-col gap-2">
      <div className="text-[12px] font-semibold leading-[1.45] text-ink/60">{t}</div>
      <div className="grid"><Button block variant="primary" icon="phone" onClick={ver}>{dosIdiomas(es, "Ver a quién llamar", "See who to call")}</Button></div>
    </div>
  );
}
