"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import * as T from "@/lib/traspaso";

/* El traspaso de un negocio (lib/traspaso.ts decide todo). Aquí solo: mismo origen, quién es la persona de la sesión y nada más. */
type No = { ok: false; mensaje: { es: string; en: string } };
const ENTRA: No = { ok: false, mensaje: { es: "Entra a tu cuenta para seguir.", en: "Sign in to continue." } };

export async function traspasoCodigo(negocio: string) {
  const u = (await mismoOrigen()) ? await yo() : null;
  return u ? T.pedirCodigoTraspaso(u.id, negocio) : ENTRA;
}
export async function traspasoPedir(negocio: string, destino: T.Destino, codigo: string) {
  const u = (await mismoOrigen()) ? await yo() : null;
  return u ? T.pedirTraspaso(u.id, negocio, destino, codigo, u.lang === "en" ? "en" : "es") : ENTRA;
}
export async function traspasoCancelar(negocio: string) {
  const u = (await mismoOrigen()) ? await yo() : null;
  return u ? T.cancelarTraspaso(u.id, negocio) : ENTRA;
}
export async function traspasoAceptar(code: string) {
  const u = (await mismoOrigen()) ? await yo() : null;
  return u ? T.aceptarTraspaso(u.id, code) : ENTRA;
}
export async function traspasoRechazar(code: string) {
  const u = (await mismoOrigen()) ? await yo() : null;
  return u ? T.rechazarTraspaso(u.id, code) : ENTRA;
}
export async function cuentaCobroConfirmar(negocio: string) {
  const u = (await mismoOrigen()) ? await yo() : null;
  return u ? T.confirmarCuentaCobro(u.id, negocio) : ENTRA;
}
