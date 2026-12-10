import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { entornoActual } from "./entorno";

/* Código de arranque del primer Admin (lib/admin.ts › arrancar): convierte en Admin a quien lo escribe, SOLO mientras no exista ningún Admin, y una vez.
   El código nunca se guarda: solo su huella (sha256 del código normalizado, «XXXX-XXXX-XXXX-XXXX-XXXX»).
   10 dic (LAUNCH «Código de arranque del primer Admin») · Cada entorno tiene SU huella:
   - el sandbox y lo local: HUELLA_SANDBOX (la del repo), salvo que el entorno traiga ADMIN_ARRANQUE_HUELLA;
   - producción (y el ensayo, que se comporta como producción): SOLO ADMIN_ARRANQUE_HUELLA, que llega sellada de los secretos del entorno de Claude Code
     (infra/comun/secretos.json, origen «sellado», máquina app; scripts/produccion/arranque-admin.mjs la genera y la sella el día de la apertura). La del
     repo NUNCA sirve en producción: quien conociera el código del sandbox se haría Admin. Sin huella válida, el arranque no existe (falla cerrado).
   Guardián arranqueConHuellaDelEntorno; al revés alrevesArranqueAdmin; prueba segent9b. */
export const HUELLA_SANDBOX = "f5afe06efbcc098a146c9b3d4f0edb2055f181e0dd1cb43bf11dde06eeab332e";
const HEX64 = /^[0-9a-f]{64}$/;

/* El código como se escribe: mayúsculas, solo letras y números, en grupos de 4 separados por guiones. */
export function normalizarCodigo(codigo: string): string {
  return String(codigo ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(.{4})(?=.)/g, "$1-");
}
export const huellaDeCodigo = (codigo: string) => createHash("sha256").update(normalizarCodigo(codigo)).digest("hex");

/* La huella que vale AQUÍ y ahora; null = el arranque no existe en este servidor. */
export function huellaVigente(): string | null {
  const delEntorno = String(process.env.ADMIN_ARRANQUE_HUELLA ?? "").trim().toLowerCase();
  if (HEX64.test(delEntorno) && delEntorno !== HUELLA_SANDBOX) return delEntorno;
  if (entornoActual() === "produccion") return null;
  return HUELLA_SANDBOX;
}

/* ¿Este código es el de arranque de este entorno? Comparación en tiempo constante. */
export function codigoDeArranqueValido(codigo: string): boolean {
  const h = huellaVigente();
  if (!h || normalizarCodigo(codigo).replace(/-/g, "").length < 20) return false;
  return timingSafeEqual(Buffer.from(huellaDeCodigo(codigo), "hex"), Buffer.from(h, "hex"));
}
