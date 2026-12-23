/* P-2b (la revisión) y A-1 · Un pedido con envío que salió y no se entregó: los dos motivos y cuánto vuelve. Sin «server-only»: el panel enseña los textos; el monto lo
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
/* Lo que hay en el cobro (centavos). cobrado incluye lo que sigue retenido; devuelto, lo que va en camino. */
export type CuentaNoEntrega = { cobrado: number; devuelto: number; envio: number; propina: number };
/* A-1 · La regla de «nadie lo recibió»: «encargo» (los encargos con fecha y Mercados: DD) o «normal» (Comida: EA-1, no vuelve nada; se preparó y se llevó). */
export type ReglaNoEntrega = "encargo" | "normal";
/* Lo que vuelve. «Nadie lo recibió»: todo menos el envío y la propina, porque el viaje se hizo (así se dijo antes de pagar); lo ya devuelto se resta. El
   impuesto y los cargos vuelven: nada de lo que se pidió se entregó. «No pudimos llevarlo»: todo lo que queda. Nunca más de lo que queda. */
export function vuelve(m: NoEntrega, x: CuentaNoEntrega, regla: ReglaNoEntrega = "encargo"): number {
  if (m === "enc_nadie" && regla === "normal") return 0;
  const queda = Math.max(0, x.cobrado - x.devuelto);
  return m === "enc_no_llevado" ? queda : Math.max(0, Math.min(queda, queda - x.envio - x.propina));
}
/* A-1 · «Nadie abre» en un pedido que no es un encargo: las tres pruebas del repartidor que lo lleva (lib/nadie-abre.ts las comprueba). */
export const ESPERA_NADIE_MIN = 5;
export const LLAMADAS_NADIE = 2;
export type PruebaNadie = "espera" | "llamadas" | "foto";
/* Cuándo cuenta una llamada (0565 › llamada_sono; los segundos y la espera, en Configuración): si la contestaron o timbró lo suficiente, y si pasó un rato desde
   la anterior que cuenta. Lo demás se le dice al repartidor, con qué hacer. */
export type LlamadaNoCuenta = "corta" | "seguida" | "no_salio" | "sin_dato";
export const LLAMADA_NO_CUENTA_L: Record<LlamadaNoCuenta, Bi> = {
  corta: { es: "Sonó muy poco: llama otra vez", en: "It barely rang: call again" },
  seguida: { es: "Muy seguida de la anterior: espera un minuto y llama otra vez", en: "Too soon after the last one: wait a minute and call again" },
  no_salio: { es: "La llamada no salió: llama otra vez", en: "The call did not go through: call again" },
  sin_dato: { es: "No se pudo confirmar que sonó: llama otra vez", en: "We could not confirm it rang: call again" },
};
/* L: en orden; sono: lo que dice la base; ini y fin en segundos (fin null = sigue hablando). La espera se mide desde el final de la última que contó. */
export function contarLlamadas(L: { sono: string; ini: number; fin: number | null }[], separa: number): { cuentan: number; ultima: LlamadaNoCuenta | null } {
  let cuentan = 0, ultima: LlamadaNoCuenta | null = null, antes: number | null = null;
  for (const k of L) {
    if (k.sono !== "si") { ultima = k.sono === "corta" || k.sono === "no_salio" ? k.sono : "sin_dato"; continue; }
    if (antes !== null && k.ini - antes < separa) { ultima = "seguida"; continue; }
    cuentan++; ultima = null; antes = k.fin ?? Infinity;
  }
  return { cuentan, ultima };
}
export const PRUEBA_NADIE_L: Record<PruebaNadie, Bi> = {
  espera: { es: `esperar ${ESPERA_NADIE_MIN} minutos desde que llegó`, en: `waiting ${ESPERA_NADIE_MIN} minutes after arriving` },
  llamadas: { es: `llamar ${LLAMADAS_NADIE} veces al cliente desde la app después de llegar`, en: `calling the customer ${LLAMADAS_NADIE} times from the app after arriving` },
  foto: { es: "la foto de la puerta", en: "the photo of the door" },
};
export const faltaNadie = (F: PruebaNadie[]): Bi => ({ es: F.map((f) => PRUEBA_NADIE_L[f].es).join("; "), en: F.map((f) => PRUEBA_NADIE_L[f].en).join("; ") });
