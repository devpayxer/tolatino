"use server";
/* Tu visita: cancelar (gratis siempre, un toque), aceptar la otra hora o «No me sirve», y cambiar la hora (AUT-53). El servidor decide. */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { cambiarHoraVisita, cancelarVisita, decidirOtraHora } from "@/lib/visitas-inm";

export async function visAccion(numero: string, que: "cancelar" | "aceptar" | "nogracias") {
  if (!(await mismoOrigen())) return { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false as const, msg: { es: "Entra para seguir.", en: "Sign in to continue." } };
  const n = String(numero ?? "");
  if (que === "cancelar") return cancelarVisita({ userId: u.id }, n);
  if (que === "aceptar" || que === "nogracias") return decidirOtraHora(u.id, n, que === "aceptar");
  return { ok: false as const, msg: { es: "No se pudo.", en: "Could not do it." } };
}
/* `visto`: el estado y la hora que la persona tenía delante; si ya no son esos, no se cambia nada. */
export async function visCambiarHora(numero: string, hora: string, visto: { estado: string; dia: string; min: number }) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false as const, msg: { es: "Entra para seguir.", en: "Sign in to continue." }, entrar: true as const };
  return cambiarHoraVisita(u.id, String(numero ?? ""), String(hora ?? ""), { estado: String(visto?.estado ?? ""), dia: String(visto?.dia ?? ""), min: Number(visto?.min) });
}
