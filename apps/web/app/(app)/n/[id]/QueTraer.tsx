"use client";
/* DO-3 · «Qué traer» de un servicio de Doctores: lo que marcó el consultorio (lib/salud-compat.ts · TRAE). La misma pieza en el servicio, antes de enviar y en tu cita. */
import * as UI from "@tolatino/ui";
import type { ComponentType } from "react";
import { traeTxt } from "@/lib/salud-compat";
import { dosIdiomas } from "@/lib/dos-idiomas";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon } = UI as unknown as Record<"Icon", ComponentType<any>>;
export function QueTraer({ trae, tele, quien, mascota, es, limpio }: { limpio?: boolean; trae: string[]; tele: boolean; /* quién lo pide: el nombre del negocio, nunca la app */ quien: string; mascota?: boolean; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const partes = [{ k: tele ? E2("TEN A MANO", "HAVE READY") : E2("QUÉ TRAER", "WHAT TO BRING"), L: traeTxt(trae, es, false) }, { k: E2("CÓMO PREPARARTE", "HOW TO GET READY"), L: traeTxt(trae, es, true), como: true }].filter((p) => p.L.length);
  if (!partes.length) return null;
  const pie = `${E2(`Lo pide ${quien}, no To’Latino.`, `${quien} asks for this, not To’Latino.`)}${partes.some((p) => p.como) ? (mascota ? E2(" Si tu mascota toma medicinas, pregunta a su veterinario antes de dejarlas.", " If your pet takes medicine, ask its vet before stopping it.") : E2(" Si tomas medicinas, pregunta a tu doctor antes de dejarlas.", " If you take medicine, ask your doctor before stopping it.")) : ""}`;
  if (limpio) return (
    <div data-pieza="que-traer" className="lf-caja ci-caja">
      {partes.map((p) => <div key={p.k}><h3 className="ci-h3">{p.k.charAt(0) + p.k.slice(1).toLocaleLowerCase(es ? "es" : "en")}</h3>{p.L.map((t) => <p key={t} className="ci-nota">{t}</p>)}</div>)}
      <p className="ci-nota">{pie}</p>
    </div>
  );
  return (
    <div data-pieza="que-traer" className="flex flex-col gap-4 rounded-[18px] border border-ink/[.07] bg-white p-4">
      {partes.map((p) => <div key={p.k}><div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{p.k}</div>
        <div className="mt-2.5 flex flex-col gap-2">{p.L.map((t) => <div key={t} className="flex items-start gap-2 text-[12.5px] font-medium leading-[1.5] text-ink/70"><span className="grid flex-none pt-0.5"><Icon name="check" size={13} color="var(--tl-open)" /></span>{t}</div>)}</div></div>)}
      <div className="text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{pie}</div>
    </div>
  );
}
