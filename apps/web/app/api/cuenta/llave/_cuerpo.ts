import { ErrorCuenta, mismoOrigen, yo } from "@/lib/cuenta";
import { leerTexto } from "@/lib/cuerpo-con-tope";

/* 8d · Lo común de las rutas de las llaves: solo desde nuestra página (mismo origen, además de SameSite), cuerpo JSON acotado y, donde va,
   la sesión. Nada de lo que manda el cliente decide la cuenta: la decide la sesión (registrar) o la llave verificada (entrar). */
export async function cuerpo(req: Request): Promise<unknown> {
  if (!(await mismoOrigen())) throw new ErrorCuenta("origen");
  const t = await leerTexto(req, 24_000); // 5 dic (9w-12d) · con tope por partes (guardián cuerpoConTope)
  if (t === null) throw new ErrorCuenta("llave_invalida");
  try { return t ? JSON.parse(t) : {}; } catch { throw new ErrorCuenta("llave_invalida"); }
}
export async function conSesion() {
  const u = await yo();
  if (!u) throw new ErrorCuenta("sin_sesion");
  return u;
}
