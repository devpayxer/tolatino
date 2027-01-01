/* C-7a (docs/diseno/plan/comida-parte-4.md, P1 a P5) · La propina que se elige: los mismos porcentajes para el envío, para recoger y para después. Sin base ni cookies.
   Comparado (regla 4): DoorDash y Uber Eats (porcentajes y «otra»; después de entregar también). Aquí nada viene marcado al recoger. */
import { leerDinero, LIM_NUM, PANTALLA_VIEJA } from "./dinero-comun";
type Bi = { es: string; en: string };
export type PropinaIn = { k: string; texto?: string };
export const PORCENTAJES = [15, 18, 20] as const;
export const PROPINA_DESPUES = { min: 100, max: 10_000 } as const;
export const dePorcentaje = (sub: number, pct: number) => Math.round((sub * pct) / 100);
/* Lo elegido en centavos. «Otra»: lo que escribió, con el mismo lector y tope de su pantalla; lo que no se lee o pasa se dice, nunca se recorta. Una pantalla de antes que manda `monto` también
   se dice: nunca queda en $0 callado. */
export function propinaElegida(p: unknown, sub: number): { ok: true; v: number } | { ok: false; msg: Bi } {
  if (!p || typeof p !== "object") return { ok: true, v: 0 };
  const x = p as { k?: unknown; texto?: unknown; monto?: unknown }, k = String(x.k);
  if (k === "otro" && typeof x.texto !== "string" && x.monto != null) return { ok: false, msg: PANTALLA_VIEJA };
  if (k === "otro") {
    const r = String(x.texto ?? "").trim() ? leerDinero(x.texto, LIM_NUM.propina) : null;
    return r && !r.ok ? { ok: false, msg: { es: `Propina: ${r.msg.es}`, en: `Tip: ${r.msg.en}` } } : { ok: true, v: r?.ok ? r.v : 0 };
  }
  const pct = PORCENTAJES.find((n) => k === `p${n}`);
  return { ok: true, v: pct ? dePorcentaje(sub, pct) : 0 };
}
