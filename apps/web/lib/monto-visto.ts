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

/* nombres: cómo se llama cada monto cuando no es «lo que se paga ahora» (el depósito de una renta se retiene al recoger). */
export function montoVisto(visto: unknown, vigente: Montos, nombres: Partial<typeof NOMBRE> = {}): Visto {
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
  return para ? { vale: false, msg: textoNuevo(vigente, falta, { ...NOMBRE, ...nombres }), vigente } : { vale: true, bajo };
}

/* Sin lo visto no se sabe si cambió: no se dice que cambió. */
function textoNuevo(m: Montos, falta: boolean, N: typeof NOMBRE): Bi {
  const L = CLAVES.filter((k) => m[k] !== undefined);
  const une = (i: "es" | "en") => L.map((k) => `${N[k][i]} ${dinero(m[k]!)}`).join(", ");
  return {
    es: `${falta ? "Revisa el precio antes de confirmar" : "El precio cambió"}: ahora ${une("es")}. Mira que esté bien y confirma otra vez.${falta ? " Si vuelve a salir, actualiza la pantalla." : ""} No se cobró nada ahora.`,
    en: `${falta ? "Check the price before you confirm" : "The price changed"}: now ${une("en")}. Make sure it is right and confirm again.${falta ? " If this shows up again, refresh the screen." : ""} Nothing was charged just now.`,
  };
}

/* Seguridad · S-70 · Las millas de un vehículo que se renta, como el precio: si ahora incluye menos por día o la de más cuesta más que lo que la persona vio (o la pantalla no lo mandó), no
   se aparta: se enseña lo de ahora y vuelve a tocar. Sin millas incluidas (0 o nada) no hay milla de más que cobrar: no hay nada que comparar. */
export type Millas = { mpd: number | null; mi: number | null };
export function millasVistas(visto: unknown, hoy: Millas | null): { vale: true } | { vale: false; msg: Bi } {
  if (!hoy?.mpd) return { vale: true };
  const v = (visto && typeof visto === "object" ? visto : {}) as Record<string, unknown>, mi = hoy.mi ?? 0;
  const falta = !Number.isSafeInteger(v.mpd) || !(Number.isSafeInteger(v.mi) || v.mi === null);
  if (!falta && (v.mpd as number) > 0 && (v.mpd as number) <= hoy.mpd && ((v.mi as number | null) ?? 0) >= mi) return { vale: true };
  return { vale: false, msg: {
    es: `${falta ? "Revisa las millas antes de confirmar" : "Las millas cambiaron"}: ahora incluye ${hoy.mpd} millas por día y la de más cuesta ${dinero(mi)}. Mira que esté bien y confirma otra vez.${falta ? " Si vuelve a salir, actualiza la pantalla." : ""} No se cobró nada ahora.`,
    en: `${falta ? "Check the miles before you confirm" : "The miles changed"}: it now includes ${hoy.mpd} miles per day and each extra mile costs ${dinero(mi)}. Make sure it is right and confirm again.${falta ? " If this shows up again, refresh the screen." : ""} Nothing was charged just now.` } };
}

/* Seguridad · S-62 (23 dic) · Lo que cuesta cancelar. La pantalla manda SIEMPRE lo que dijo que se pierde, en centavos (0 = «gratis»); el motor lo compara con lo que
   sale al calcularlo con la fila bloqueada, dentro de la transacción y ANTES de cambiar el estado. Si ahora cuesta más, o no llegó, no se cancela nada: se enseña el
   costo de ahora y la persona decide otra vez. El cargo es lo que la persona PIERDE de verdad: lo que queda pagado (lo ya devuelto no cuenta) o lo retenido que se le cobraría. Si cuesta menos, se cancela con lo menor. Un segundo toque de algo que ya se canceló contesta eso, no esto. */
export type CargoVisto = { vale: true; bajo: boolean } | { vale: false; msg: Bi; cargo: number };
export function cargoVisto(visto: unknown, cargo: number): CargoVisto {
  if (!Number.isSafeInteger(cargo) || cargo < 0) throw new Error("cargoVisto: lo que cuesta cancelar no es un monto");
  if (Number.isSafeInteger(visto) && (visto as number) >= cargo) return { vale: true, bajo: (visto as number) > cargo };
  const falta = !Number.isSafeInteger(visto), es = falta ? " Si vuelve a salir, actualiza la pantalla." : "", en = falta ? " If this shows up again, refresh the screen." : "";
  return { vale: false, cargo, msg: cargo
    ? { es: `Cancelar ahora cuesta ${dinero(cargo)}. Todavía no se canceló nada: revisa y decide.${es}`, en: `Canceling now costs ${dinero(cargo)}. Nothing has been canceled yet: check it and decide.${en}` }
    : { es: `Cancelar es gratis. Todavía no se canceló nada: confirma otra vez.${es}`, en: `Canceling is free. Nothing has been canceled yet: confirm again.${en}` } };
}
