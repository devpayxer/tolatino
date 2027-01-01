"use server";
/* C-11b · La mesa, del lado de la persona: pedir una ronda, quitarla antes de que empiece, sumarse a la cuenta y pagar. El monto lo decide el servidor; la pantalla manda siempre lo que mostró y, si ahora es
   más, no se cobra nada. Reglas y dinero: lib/mesa-qr.ts y lib/mesa-qr-cobro.ts. */
import { mismoOrigen, yo } from "@/lib/cuenta";
import { cancelarRonda, pedirRonda, precioRonda, sumarme, type LineaIn, type RondaIn } from "@/lib/mesa-qr";
import { cuantoPago, pagarMesa, type PagoIn } from "@/lib/mesa-qr-cobro";

const NO = { ok: false as const, msg: { es: "No se pudo. Recarga la página.", en: "Could not do it. Reload the page." } };
async function quien() {
  if (!(await mismoOrigen())) return null;
  return yo();
}
const t = (v: unknown) => String(v ?? "");

export async function mesaPrecio(codigo: string, lineas: LineaIn[]) {
  const u = await quien(); if (!u) return NO;
  return precioRonda(u.id, t(codigo), lineas);
}
export async function mesaPedir(x: RondaIn) {
  const u = await quien(); if (!u || !x || typeof x !== "object") return NO;
  return pedirRonda(u.id, { ...x, codigo: t(x.codigo), visto: Number(x.visto), clave: t(x.clave) });
}
export async function mesaCancelar(ronda: string) {
  const u = await quien(); if (!u) return NO;
  return cancelarRonda(u.id, t(ronda));
}
export async function mesaSumarme(codigo: string) {
  const u = await quien(); if (!u) return NO;
  return sumarme(u.id, t(codigo));
}
export async function mesaCuanto(cuenta: string, modo: string, partes: number) {
  const u = await quien(); if (!u) return NO;
  return cuantoPago(u.id, t(cuenta), t(modo), Number(partes));
}
export async function mesaPagar(x: PagoIn) {
  const u = await quien(); if (!u || !x || typeof x !== "object") return NO;
  return pagarMesa(u.id, { cuenta: t(x.cuenta), modo: t(x.modo), partes: x.partes === undefined ? undefined : Number(x.partes), propina: Number(x.propina), pm: t(x.pm), visto: Number(x.visto), clave: t(x.clave) });
}
