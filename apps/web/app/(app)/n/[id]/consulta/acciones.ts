"use server";
/* El Booking de Doctores: las horas libres (las decide el servidor) y enviar. Ver las horas no pide cuenta; enviar sí, y el
   servidor vuelve a revisar todo (seguro tuyo, hora libre, profesional con licencia). */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { avisarCitaSalud, enviarCitaSalud, horasSalud, type CitaSaludIn } from "@/lib/citas-salud";
import { ENTORNO } from "@/lib/entorno";
import { esperar, esperasAqui, type EsperaRes } from "@/lib/salud-espera";

// solo lectura
export async function horasDeConsulta(negocio: string, svc: string, con: string, i: number) {
  return horasSalud(String(negocio ?? ""), String(svc ?? ""), String(con ?? "any"), Number(i));
}
export async function pedirConsulta(negocio: string, f: CitaSaludIn) {
  if (!(await mismoOrigen())) return { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u) return { ok: false as const, msg: { es: "Entra para enviar.", en: "Sign in to send." }, entrar: true as const };
  const r = await enviarCitaSalud(u.id, String(negocio ?? ""), f, ENTORNO);
  if (r.ok) await avisarCitaSalud(r.numero).catch(() => undefined);
  return r;
}

/* DO-3 · La lista de espera de un día lleno: entrar o salir. */
export async function esperarDia(negocio: string, svc: string, con: string, ymd: string, on: boolean): Promise<EsperaRes> {
  if (!(await mismoOrigen())) return { ok: false, on: !on, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
  const u = await yo();
  if (!u?.first_name) return { ok: false, on: false, entrar: true };
  return esperar(u.id, String(negocio ?? ""), String(svc ?? ""), String(con ?? "any"), String(ymd ?? ""), on === true);
}
// solo lectura
export async function diasQueEspero(negocio: string, svc: string, con: string): Promise<string[]> {
  const u = await yo();
  return u ? esperasAqui(u.id, String(negocio ?? ""), String(svc ?? ""), String(con ?? "any")) : [];
}
