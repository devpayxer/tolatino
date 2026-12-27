import type { CitaVista } from "./citas";

/* 27 dic (HGR-62 y su familia) · Por qué el cliente no le paga nada al negocio por esta visita: la cubre su plan, vuelve por garantía, o el negocio la marcó «Gratis». Sin depósito y sin nada más aprobado;
   con algo aprobado o por pagar, null: manda la cuenta de siempre. La pantalla no dice «antes de pagar» ni «Le pagas $0». El aviso de «Listo» usa la misma cuenta en la base: citas-flujo › avisoListo. */
export type Cubierta = "plan" | "garantia" | "gratis";
export function cubierta(c: Pick<CitaVista, "plan" | "garantiaSinCargo" | "gratis" | "total" | "dep" | "est">): Cubierta | null {
  const d = c.est?.dinero, L = [...(c.est?.estimado?.lineas ?? []), ...(c.est?.extras ?? [])];
  if (c.dep || c.total || d?.cierre.tarjeta || d?.cierre.local || d?.vuelve || d?.mostrador || L.some((l) => l.dec === "ok")) return null;
  return c.plan ? "plan" : c.garantiaSinCargo ? "garantia" : c.gratis ? "gratis" : null;
}
