/* Seguridad · S-48 (23 dic) · Lo que la persona vio y lo que se le cobra. Una cuenta para todo motor que retiene, cobra o deja fijado un monto a partir de un
   toque: la pantalla manda SIEMPRE lo que mostró, y el motor lo compara con lo que acaba de leer, dentro de la transacción y ANTES de retener o guardar.
   · `total`: lo que cuesta. `deposito`: lo que se retiene o se cobra ahora, si es otro. `cuota`: lo de cada pago o cada mes. Todo en centavos enteros.
   · Si algo de lo vigente es MAYOR que lo visto, o la pantalla no lo mandó (una app anterior), no se retiene ni se guarda nada: se enseña lo nuevo y la persona
     vuelve a tocar. Se mira cada monto por su lado: un total menor con un depósito mayor también para.
   · Si bajó, vale: se cobra lo vigente (el menor) y `bajo` dice que hay que contárselo.
   · Aprobar lo que propuso la otra parte (un peso, un extra, una cuota) lleva además su id o su versión, comparado con la fila bloqueada.
   · Va DESPUÉS de mirar si ese mismo toque ya entró (la clave): un doble toque que ya cobró no puede contestar «no se cobró nada».
   Puro y sin dependencias: lo usan los motores y las pantallas (el tipo). Guardián montoQueVio; casos en pruebas/alreves/alrevesMontoQueVio.cjs. */
export type Montos = { total: number; deposito?: number; cuota?: number };
type Bi = { es: string; en: string };
export type Visto = { vale: true; bajo: boolean } | { vale: false; msg: Bi; vigente: Montos };
const CLAVES = ["total", "deposito", "cuota"] as const;
const dinero = (n: number): string => "$" + (n / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NOMBRE: Record<(typeof CLAVES)[number], Bi> = {
  total: { es: "el total es", en: "the total is" },
  deposito: { es: "lo que se paga ahora es", en: "what you pay now is" },
  cuota: { es: "cada pago es", en: "each payment is" },
};

export function montoVisto(visto: unknown, vigente: Montos): Visto {
  const v = (visto && typeof visto === "object" ? visto : {}) as Record<string, unknown>;
  let para = false, bajo = false, falta = false;
  if (vigente.total === undefined) throw new Error("montoVisto: falta el total vigente");
  for (const k of CLAVES) {
    const hoy = vigente[k], antes = v[k];
    if (hoy === undefined) continue;
    if (!Number.isSafeInteger(hoy) || hoy < 0) throw new Error(`montoVisto: lo vigente no es un monto (${k})`);
    if (!Number.isSafeInteger(antes) || (antes as number) < hoy) para = true;
    else if ((antes as number) > hoy) bajo = true;
    if (!Number.isSafeInteger(antes)) falta = true;
  }
  return para ? { vale: false, msg: textoNuevo(vigente, falta), vigente } : { vale: true, bajo };
}

/* Sin lo visto no se sabe si cambió: no se dice que cambió. */
function textoNuevo(m: Montos, falta: boolean): Bi {
  const L = CLAVES.filter((k) => m[k] !== undefined);
  const une = (i: "es" | "en") => L.map((k) => `${NOMBRE[k][i]} ${dinero(m[k]!)}`).join(", ");
  return {
    es: `${falta ? "Revisa el precio antes de confirmar" : "El precio cambió"}: ahora ${une("es")}. Mira que esté bien y confirma otra vez. No se cobró nada ahora.`,
    en: `${falta ? "Check the price before you confirm" : "The price changed"}: now ${une("en")}. Make sure it is right and confirm again. Nothing was charged just now.`,
  };
}
