"use server";
import { avisarSiFuimos } from "@/lib/avisos";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { seguirNumero } from "@/lib/mesa-garantia";
import { anotarEspera, soltarEspera } from "@/lib/mesa-espera";
import { avisarRespuestaMesa, rsvCliente, rsvContestar } from "@/lib/reservas";

/* El cliente sobre su reservación (APP-NEG-RESERVA-ESTADO): cancelar, decir que no a la hora propuesta, avisar que llega
   tarde, «Sí fuimos» cuando marcaron que no llegó, «Entendido» a un cambio que no se pudo. Solo quien la hizo. */
type Bi = { es: string; en: string };
export async function reservaAccion(numero: string, que: "cancelar" | "nogracias" | "tarde" | "chgvisto" | "sifuimos" | "noestoy", extra?: string | number, visto?: number, nota?: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo.", en: "Could not do it." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (!["cancelar", "nogracias", "tarde", "chgvisto", "sifuimos", "noestoy"].includes(que)) return { ok: false, msg: { es: "Esa acción no existe.", en: "That action does not exist." } };
  const r = await rsvCliente(u.id, String(numero ?? ""), que, extra, "user", typeof visto === "number" ? visto : undefined, typeof nota === "string" ? nota : undefined);
  if (r.ok && (que === "cancelar" || que === "sifuimos" || que === "noestoy")) await seguirNumero(String(numero)); // C-11a · el aviso del cargo, o de que no está de acuerdo
  if (r.ok && que === "sifuimos") await avisarSiFuimos(String(numero)).catch((e) => console.error(`[mesas] ${numero}: el aviso de «Sí fuimos» no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return r;
}

/* C-11a · El restaurante propuso otro día u otra hora, para una solicitud o para una mesa ya confirmada: aceptar lo que se VIO (`visto`: el día y la hora) o, en la confirmada, quedarse con la suya.
   Es la única puerta para aceptar; el restaurante recibe su aviso. */
export async function reservaContestar(numero: string, acepta: boolean, visto: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo.", en: "Could not do it." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const r = await rsvContestar(u.id, String(numero ?? ""), acepta === true, String(visto ?? ""));
  if (r.ok && acepta === true) await seguirNumero(String(numero)); // C-11a · la hora la cambió el restaurante: su tarjeta ya no está en garantía
  if (r.ok) await avisarRespuestaMesa(String(numero), acepta === true ? "biz_rsv_prop_ok" : "biz_rsv_prop_no").catch((e) => console.error(`[mesas] ${numero}: el aviso de la respuesta no salió: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  return r;
}

/* 9t · «Avísame si se libera a esa hora» (anotarse) y salir de la lista o «No, gracias» a la mesa que se le guardó (soltar). Solo la persona de
   la solicitud: el servidor lo vuelve a mirar todo (lib/mesa-espera.ts). */
export async function esperaAccion(numero: string, que: "anotar" | "soltar", id?: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  if (!(await mismoOrigen())) return { ok: false, msg: { es: "No se pudo.", en: "Could not do it." } };
  const u = await yo();
  if (!u) return { ok: false, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  if (que === "anotar") return anotarEspera(u.id, String(numero ?? ""));
  if (que === "soltar") return (await soltarEspera(u.id, String(id ?? ""))) ? { ok: true } : { ok: false, msg: { es: "Ya no estás en esa lista.", en: "You are no longer on that list." } };
  return { ok: false, msg: { es: "Esa acción no existe.", en: "That action does not exist." } };
}
