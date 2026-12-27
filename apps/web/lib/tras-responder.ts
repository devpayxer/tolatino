import "server-only";
import { after } from "next/server";

/* Seguridad · S-45 (23 dic) · Trabajo que nadie espera: corre cuando la respuesta ya salió (after() de Next, que lo termina también en un apagado ordenado). Así lo
   que tarda un aviso no se nota en lo que se contesta. Si falla, queda en el registro; nunca rompe la acción que lo pidió.
   Fuera de una petición (un barrido, una prueba que llama a la función) no hay respuesta que esperar: se hace ahí mismo.
   OJO: si el proceso se cae de golpe entre la respuesta y este trabajo, el trabajo no se hace; lo que no se puede perder lleva además su fila en la base. */
export async function trasResponder(que: string, fn: () => Promise<unknown>): Promise<void> {
  const hacer = async () => { try { await fn(); } catch (e) { console.error(`[tras responder] ${que}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); } };
  let ahi = false;
  try { after(hacer); } catch { ahi = true; }
  if (ahi) await hacer();
}
