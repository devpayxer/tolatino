"use client";
/* 30 dic (MG) · «Qué traer» de un servicio de Doctores en el diseño nuevo, con los mismos textos y props de QueTraer. */
import { traeTxt } from "@/lib/salud-compat";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { NotasL } from "./Flujo";

export function QueTraerL({ trae, tele, quien, mascota, es }: { trae: string[]; tele: boolean; quien: string; mascota?: boolean; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), si = traeTxt(trae, es, false), como = traeTxt(trae, es, true);
  if (!si.length && !como.length) return null;
  return <div data-pieza="que-traer">{si.length ? <NotasL titulo={tele ? E2("Ten a mano", "Have ready") : E2("Qué traer", "What to bring")} l={si.map((t) => ["ok", t])} /> : null}{como.length ? <NotasL titulo={E2("Cómo prepararte", "How to get ready")} l={como.map((t) => ["ok", t])} /> : null}
    <p className="lf-leg">{E2(`Lo pide ${quien}, no To’Latino.`, `${quien} asks for this, not To’Latino.`)}{como.length ? (mascota ? E2(" Si tu mascota toma medicinas, pregunta a su veterinario antes de dejarlas.", " If your pet takes medicine, ask its vet before stopping it.") : E2(" Si tomas medicinas, pregunta a tu doctor antes de dejarlas.", " If you take medicine, ask your doctor before stopping it.")) : ""}</p></div>;
}
