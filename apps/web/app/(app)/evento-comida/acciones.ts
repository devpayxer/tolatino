"use server";
/* C-8a y C-8b · Un evento con comida (catering, chef, barra sin alcohol o camión), del lado de la persona: pedir, aceptar, pagar el resto, cambiar, cancelar y la propina. El monto lo decide el servidor;
   la pantalla manda siempre lo que mostró y, si ahora es más, no se cobra ni se cancela nada. Reglas y dinero: lib/catering.ts y lib/catering-cobro.ts. */
import { pausarSemanaChef, seguirSemanaChef, tarjetaSemanaChef, terminarSemanaChef } from "@/lib/chef-semana";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { aceptarCambioCatering, aceptarCatering, alCancelar, cancelarCatering, dejarComoEstaba, pedirCambioCatering, pedirCatering, type AceptarIn, type PedirIn } from "@/lib/catering";
import { cambiarTarjetaCatering, pagarResto, propinaCatering } from "@/lib/catering-cobro";

const NO = { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
async function quien() {
  if (!(await mismoOrigen())) return null;
  return yo();
}
const t = (v: unknown) => String(v ?? "");

export async function cateringPedir(negocio: string, f: PedirIn) {
  const u = await quien(); if (!u || !f || typeof f !== "object") return NO;
  return pedirCatering(u.id, t(negocio), f);
}
export async function cateringAceptar(numero: string, x: AceptarIn) {
  const u = await quien(); if (!u || !x || typeof x !== "object") return NO;
  return aceptarCatering(u.id, t(numero), { version: Number(x.version), pm: t(x.pm), visto: x.visto, autoriza: x.autoriza === true, clave: t(x.clave) });
}
export async function cateringPedirCambio(numero: string, f: { nota: string; personas?: number | null; fecha?: string | null; m?: number | null }) {
  const u = await quien(); if (!u || !f || typeof f !== "object") return NO;
  return pedirCambioCatering(u.id, t(numero), { nota: t(f.nota), personas: f.personas ?? null, fecha: f.fecha ?? null, m: f.m ?? null });
}
export async function cateringCambio(numero: string, que: "aceptar" | "dejar", version?: number, visto?: { total: number }) {
  const u = await quien(); if (!u) return NO;
  if (que === "dejar") return dejarComoEstaba(u.id, t(numero));
  return que === "aceptar" ? aceptarCambioCatering(u.id, t(numero), Number(version), visto as { total: number }) : NO;
}
export async function cateringPagarResto(numero: string, pm: string, visto: number) {
  const u = await quien(); if (!u) return NO;
  return pagarResto(u.id, t(numero), t(pm), Number(visto));
}
export async function cateringTarjeta(numero: string, pm: string) {
  const u = await quien(); if (!u) return NO;
  return cambiarTarjetaCatering(u.id, t(numero), t(pm));
}
/* Lo que se pierde y lo que vuelve si cancela ahora: para la hoja, antes de tocar «Cancelar». */
export async function cateringSiCancelo(numero: string) {
  const u = await quien();
  return u ? alCancelar(u.id, t(numero)) : null;
}
export async function cateringCancelar(numero: string, visto: number) {
  const u = await quien(); if (!u) return NO;
  return cancelarCatering(u.id, t(numero), Number(visto));
}
export async function cateringPropina(numero: string, cents: number, pm: string) {
  const u = await quien(); if (!u) return NO;
  return propinaCatering(u.id, t(numero), Number(cents), t(pm));
}

/* C-8b · El chef de cada semana (lib/chef-semana.ts). */
export async function chefPausar(id: string) {
  const u = await quien(); if (!u) return NO;
  return pausarSemanaChef(u.id, t(id));
}
export async function chefSeguir(id: string, x: { pm: string; visto: number; autoriza: boolean }) {
  const u = await quien(); if (!u || !x || typeof x !== "object") return NO;
  return seguirSemanaChef(u.id, t(id), { pm: t(x.pm), visto: Number(x.visto), autoriza: x.autoriza === true });
}
export async function chefTerminar(id: string) {
  const u = await quien(); if (!u) return NO;
  return terminarSemanaChef(u.id, t(id));
}
export async function chefTarjeta(id: string, pm: string) {
  const u = await quien(); if (!u) return NO;
  return tarjetaSemanaChef(u.id, t(id), t(pm));
}
