"use client";
/* DO-3 · «Qué traer» de un servicio de Doctores: lo que marcó el consultorio (lib/salud-compat.ts · TRAE). La misma pieza en el servicio, antes de enviar y en tu cita. */
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import { traeTxt } from "@/lib/salud-compat";
import { dosIdiomas } from "@/lib/dos-idiomas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;
export function QueTraer({ trae, tele, es }: { trae: string[]; tele: boolean; es: boolean }) {
  const L = traeTxt(trae, es);
  if (!L.length) return null;
  return (
    <div data-pieza="que-traer" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
      <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{tele ? dosIdiomas(es, "TEN A MANO", "HAVE READY") : dosIdiomas(es, "QUÉ TRAER", "WHAT TO BRING")}</div>
      <div className="mt-2.5 flex flex-col gap-2">{L.map((t) => <div key={t} className="flex items-start gap-2 text-[12.5px] font-medium leading-[1.5] text-ink/70"><span className="grid flex-none pt-0.5"><Icon name="check" size={13} color="var(--tl-open)" /></span>{t}</div>)}</div>
    </div>
  );
}
