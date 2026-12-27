#!/usr/bin/env node
/* 27 dic · ¿Cuánto le falta a la app para no caber al construirse? Lee lo que anotó cada proceso que compiló (apps/web/lib/pico-memoria.ts, dentro de la imagen) y dice el pico
   y su parte del tope. Desde el 80 % avisa; desde el 90 % sale con error: se baja el pico, no se sube el tope (el servidor tiene 8 GB). Sin medidas también es error.
   Uso: node scripts/ci/pico-memoria.mjs <carpeta>. Guardián imagenAvisaAntesDelTope. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const AVISO = 0.8, ROJO = 0.9, TOPE_MB = 3072;
/** medidas: [{ picoMB, topeMB }]. El tope que cuenta es el escrito en la receta, no el que diga Node (que le suma lo suyo). */
export function juzgar(medidas) {
  const buenas = medidas.filter((m) => Number.isFinite(m?.picoMB) && m.picoMB > 0);
  // Un proceso que apenas compiló no dice nada: la app no cabe en 500 MB. Si es lo más alto que hay, no se midió el que compila el servidor.
  const pico = Math.max(0, ...buenas.map((m) => m.picoMB)), parte = pico / TOPE_MB;
  if (pico < 500) return { ok: false, aviso: false, texto: `no hay una medida creíble del pico (${pico} MB en ${buenas.length} procesos)` };
  const texto = `construir la app pidió ${pico} MB de ${TOPE_MB} (${Math.round(parte * 100)} %)`;
  return { ok: parte < ROJO, aviso: parte >= AVISO && parte < ROJO, texto };
}
export const leer = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => { try { return JSON.parse(readFileSync(join(dir, f), "utf8")); } catch { return null; } }) : []);

if (process.argv[1]?.endsWith("pico-memoria.mjs")) {
  const r = juzgar(leer(process.argv[2] ?? "apps/web/.next/pico-memoria"));
  if (!r.ok) { console.log(`::error::PICO DE MEMORIA · ${r.texto}. Desde el ${ROJO * 100} % es rojo: hay que bajar lo que pide el build, no subir el tope.`); process.exit(1); }
  console.log(`${r.aviso ? "::warning::" : ""}PICO DE MEMORIA · ${r.texto}${r.aviso ? `. Desde el ${AVISO * 100} % avisa: baja lo que pide el build antes de que no quepa.` : ""}`);
}
