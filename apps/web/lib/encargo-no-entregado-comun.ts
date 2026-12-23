/* P-2b (la revisión) · Un encargo que salió y no se entregó: los dos motivos y cuánto vuelve. Sin «server-only»: el panel enseña los textos; el monto lo
   calcula siempre el servidor (lib/encargo-no-entregado.ts) con esta misma cuenta. */
type Bi = { es: string; en: string };
export const NO_ENTREGA = ["enc_nadie", "enc_no_llevado"] as const;
export type NoEntrega = (typeof NO_ENTREGA)[number];
export const esNoEntrega = (m: unknown): m is NoEntrega => (NO_ENTREGA as readonly unknown[]).includes(m);
export const NO_ENTREGA_SQL = `('enc_nadie', 'enc_no_llevado')`;
export const NO_ENTREGA_L: Record<NoEntrega, Bi> = {
  enc_nadie: { es: "Nadie lo recibió", en: "Nobody received it" },
  enc_no_llevado: { es: "El negocio no pudo llevarlo", en: "The business could not deliver it" },
};
/* Lo que hay en el cobro (centavos). devuelto incluye lo que va en camino. */
export type CuentaNoEntrega = { cobrado: number; devuelto: number; envio: number; propina: number };
/* Lo que vuelve. «Nadie lo recibió»: todo menos el envío y la propina, porque el viaje se hizo (así se dijo antes de pagar); lo ya devuelto se resta. El
   impuesto y los cargos vuelven: nada de lo que se pidió se entregó. «No pudimos llevarlo»: todo lo que queda. Nunca más de lo que queda. */
export function vuelve(m: NoEntrega, x: CuentaNoEntrega): number {
  const queda = Math.max(0, x.cobrado - x.devuelto);
  return m === "enc_no_llevado" ? queda : Math.max(0, Math.min(queda, queda - x.envio - x.propina));
}
