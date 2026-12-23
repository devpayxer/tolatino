/* 25 nov (LAUNCH «promete antes de actuar» d/e) · UNA regla para el dinero que ve el cliente, en las pantallas, los avisos y lo que dice el servidor:
   sin centavos si son .00 y con dos decimales si no («$45», «$52.50»; nunca «$52.5» ni «$45.00»). Sin «server-only»: la usan las pantallas. Guardián
   dineroUnDecimal (un formateador de dinero con maximumFractionDigits y sin minimumFractionDigits deja «$52.5»).
   25 nov (revisión de 8d7d0c1) · Un negativo lleva el signo delante del «$» («-$45»); el cero negativo, undefined y NaN dan «$0». */
export const usd = (c: number): string => {
  const n = Number(c); const r = Math.round(Number.isFinite(n) ? n : 0);
  const a = Math.abs(r);
  return `${r < 0 ? "-" : ""}$${(a / 100).toLocaleString("en-US", { minimumFractionDigits: a % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
};

/* C-b1 (22 dic, 0572) · El impuesto en ENTEROS con una tasa de hasta tres decimales (8.875 %): la misma cuenta que round(centavos × tasa / 100) de la base, sin
   coma flotante. No dice dónde se redondea: eso lo decide quien llama, como hoy.
   · tasaEnMilesimas: 8.875 → 8875. Sin tasa (null, undefined), un texto vacío, negativa, de más de 100 o con más de tres decimales → null.
   · impuestoExacto: el impuesto de una línea SIN redondear, en cienmilésimas de centavo (se suman y se redondean una vez: comida, por grupo).
   · redondearImpuesto: de ahí a centavos (la mitad sube).
   · impuestoDeLinea: las dos juntas (mercado, apartados y encargos redondean por línea).
   · impuestoDeGrupo: varias líneas que se redondean juntas (comida: lo que no es alcohol, y el alcohol). Una sola sin tasa → null.
   Sin tasa el resultado es null, NUNCA 0: quien llama lo rechaza con su mensaje. Guardián impuestoPorClase. */
export const tasaEnMilesimas = (pct: number | string | null | undefined): number | null => {
  if (pct === null || pct === undefined || (typeof pct === "string" && !pct.trim())) return null;
  const x = Number(pct) * 1000, m = Math.round(x);
  return Number.isFinite(x) && Math.abs(x - m) < 1e-6 && m >= 0 && m <= 100_000 ? m : null;
};
export const impuestoExacto = (centavos: number, pct: number | string | null | undefined): number | null => {
  const m = tasaEnMilesimas(pct);
  return m === null || !Number.isSafeInteger(centavos) || centavos < 0 || !Number.isSafeInteger(centavos * m) ? null : centavos * m;
};
export const redondearImpuesto = (exacto: number): number => { const resto = exacto % 100_000; return (exacto - resto) / 100_000 + (resto >= 50_000 ? 1 : 0); };
export const impuestoDeLinea = (centavos: number, pct: number | string | null | undefined): number | null => {
  const e = impuestoExacto(centavos, pct);
  return e === null ? null : redondearImpuesto(e);
};
export const impuestoDeGrupo = (L: readonly { c: number; pct: number | string | null | undefined }[]): number | null => {
  let suma = 0;
  for (const x of L) { const e = impuestoExacto(x.c, x.pct); if (e === null) return null; suma += e; }
  return redondearImpuesto(suma);
};
/* Regla 12 · Lo que se le dice al cliente cuando un artículo no tiene tasa (a la app le falta saber qué impuesto le toca en ese lugar): se ve, y no se pide. La
   misma frase en comida, mercado, sustituto, apartado (en línea y en la caja) y encargo. */
export const sinTasa = (n: { es: string; en?: string }): { es: string; en: string } => ({
  es: `«${n.es}» todavía no se puede pedir en la app. Quítalo para seguir; en el negocio te dicen cómo comprarlo.`,
  en: `“${n.en || n.es}” cannot be ordered in the app yet. Remove it to continue; the business can tell you how to buy it.` });
/* Con un cupón, el impuesto va sobre lo que queda: el de lo que el cupón rebaja (nunca el alcohol), en la proporción que deja el descuento. La usan el servidor
   (lib/pedir.ts) y la pantalla de pago (Pagar.tsx). */
export const impuestoConDescuento = (impuesto: number, sub: number, desc: number): number => (sub > 0 && desc > 0 ? Math.round((impuesto * (sub - desc)) / sub) : impuesto);
/* Lo que el equipo escribe como tasa: «8.875» → 8875 milésimas; «0» → 0. Estricto como centesimasDeTexto: «-5», «5 %», «8.8755», «1e1», «8,5» o vacío → null. */
export const milesimasDeTexto = (t: unknown): number | null => {
  const m = typeof t === "string" ? /^(\d{1,3})(?:\.(\d{1,3}))?$/.exec(t.trim()) : null;
  return m ? Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0") || "0") : null;
};

/* BJ (0317) · «Cobrar ahora» sin pérdida, lo que comparten Configuración (config.ts) y Tarifas (reparto-tarifas.ts): el «no» de la base (los triggers
   delivery_rates_sin_perdida, delivery_rate_voids_sin_perdida y platform_config_cobrar_ahora) lleva hint = 'cobrar_ahora_sin_perdida'; pctBp dice
   «3.5 %» desde centésimas de punto. Guardián cobrarAhoraSinPerdida. */
export const esBajoPisoCobrarAhora = (e: unknown) => (e as { code?: string; hint?: string } | null)?.code === "23514" && (e as { hint?: string }).hint === "cobrar_ahora_sin_perdida";
export const pctBp = (bp: number) => `${(bp / 100).toFixed(2).replace(/\.?0+$/, "")} %`;

/* 11 dic (QA6) · Lo que escribe una persona (el equipo o un negocio) al MOVER dinero (devolver, ajustar): el monto y el motivo, con UNA regla en el servidor.
   Antes cada acción lo leía a su modo: «-5» se leía 5 (se quitaba el signo), «5.001» se redondeaba, el motivo vacío o de 800 letras pasaba. Ahora:
   · centavosDeTexto: «5», «5.5», «5.00», «$1,250.75» → centavos (entero > 0, hasta $1,000,000); nunca quita un signo ni letras: «-5», «0», «5.001», «5 dólares»,
     «1e3» → null (la acción dice MONTO_MAL y no toca nada). Lo que queda por devolver lo sigue decidiendo el servidor con el cobro bloqueado.
   · centavosEnteros: lo mismo para un número de centavos que llega ya entero (el panel).
   · motivoDinero: sin caracteres de control ni invisibles de dirección, espacios juntos, obligatorio (min letras) y con tope (max): lo que pasa se rechaza,
     nunca se recorta en silencio (MOTIVO_DEVOLUCION_MAX: lo que guarda la devolución y ve el cliente). `etiqueta`: lo que la pantalla le pide a la persona
     («motivo» o «nota»), para que el «no» use su palabra (las de nota son las de siempre: «Escribe la nota (mínimo 4 letras).»).
   «5.» se lee 5.00 (como antes); «.» solo, «5.5.5» o «5,5» no.
   Guardián dineroEntradaEstricta. Sin «server-only» (este archivo lo usan las pantallas): son funciones puras. */
export type TextoBi = { es: string; en: string };
export const MONTO_MAX_CENTAVOS = 100_000_000;
export const MOTIVO_DEVOLUCION_MAX = 300;
export const MONTO_MAL: TextoBi = { es: "Escribe el monto en dólares: mayor que cero y con dos decimales como máximo (por ejemplo 5 o 5.25).",
  en: "Write the amount in dollars: more than zero and at most two decimals (for example 5 or 5.25)." };
export const centavosDeTexto = (t: unknown): number | null => {
  if (typeof t !== "string" && typeof t !== "number") return null;
  const x = String(t).trim().replace(/^\$\s*/, "");
  const m = /^(\d{1,3}(?:,\d{3})+|\d{1,9}|)(?:\.(\d{0,2}))?$/.exec(x);
  if (!m || (!m[1] && !m[2])) return null;
  const c = Number((m[1] || "0").replace(/,/g, "")) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  return Number.isSafeInteger(c) && c > 0 && c <= MONTO_MAX_CENTAVOS ? c : null;
};
export const centavosEnteros = (n: unknown): number | null => (typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= MONTO_MAX_CENTAVOS ? n : null);
const CONTROL = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
export const sinControl = (t: unknown): string => String(t ?? "").replace(CONTROL, " ").replace(/\s+/g, " ").trim();
export const motivoDinero = (t: unknown, o: { min?: number; max?: number; etiqueta?: "motivo" | "nota" } = {}): { ok: true; m: string } | { ok: false; msg: TextoBi } => {
  const min = o.min ?? 1, max = o.max ?? 500, m = typeof t === "string" ? sinControl(t) : "", nota = o.etiqueta === "nota";
  if (m.length < min) return { ok: false, msg: nota
    ? (min > 1 ? { es: `Escribe la nota (mínimo ${min} letras).`, en: `Write the note (at least ${min} letters).` } : { es: "Escribe la nota.", en: "Write the note." })
    : (min > 1 ? { es: `Escribe el motivo (${min} letras o más).`, en: `Write the reason (${min} characters or more).` } : { es: "Escribe el motivo.", en: "Write the reason." }) };
  if (m.length > max) return { ok: false, msg: nota ? { es: `La nota va hasta ${max} letras.`, en: `The note can be up to ${max} characters.` } : { es: `El motivo va hasta ${max} letras.`, en: `The reason can be up to ${max} characters.` } };
  return { ok: true, m };
};
/* «0», «0.00» o «$0.»: un cero escrito (no un monto mal escrito). Lo usa quien acepta «sin monto» (Colas › Ayuda: resolver sin devolver). */
export const esCeroTexto = (t: unknown): boolean => (typeof t === "string" || typeof t === "number") && /^\$?\s*0+(?:\.0{0,2})?$/.test(String(t).trim());
