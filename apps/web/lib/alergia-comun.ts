import { NUEVE } from "./dieta";
import { notaLinea } from "./nota-linea";

/* C-6, pieza 7 (reglas 12 y 13) · Lo que comparten la pantalla y el servidor de la petición de alergia de un pedido. Pura, sin base ni cookies: el teléfono la usa para avisar antes de
   enviar y el servidor (lib/alergia-pedido.ts) la vuelve a correr y decide. */
type Bi = { es: string; en: string };
export type RespuestaAlergia = "pendiente" | "aceptada" | "ajuste" | "rechazada";
export type PeticionLeida = { alergenos: (typeof NUEVE)[number][]; nota: string | null };
export const NOTA_ALERGIA_MAX = 200;

export function alergiaValida(x: unknown): { ok: true; peticion: PeticionLeida | null } | { ok: false; msg: Bi } {
  const mal = { ok: false as const, msg: { es: "Revisa tu petición de alergia y vuelve a enviarla.", en: "Check your allergy request and send it again." } };
  if (x === null || x === undefined) return { ok: true, peticion: null };
  if (typeof x !== "object" || Array.isArray(x)) return mal;
  const { alergenos: a, nota: t } = x as { alergenos?: unknown; nota?: unknown };
  if (a !== undefined && (!Array.isArray(a) || a.some((k) => !NUEVE.includes(k)))) return mal;
  if (t !== undefined && t !== null && typeof t !== "string") return mal;
  const alergenos = NUEVE.filter((k) => ((a as unknown[]) ?? []).includes(k)), n = notaLinea(t, NOTA_ALERGIA_MAX);
  if (!n.ok) return n;
  return { ok: true, peticion: alergenos.length || n.nota ? { alergenos, nota: n.nota } : null };
}
