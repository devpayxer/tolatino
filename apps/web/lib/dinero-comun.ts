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
/* Lo que el equipo escribe como tasa: «8.875» → 8875 milésimas; «0» → 0. «8,5» → 8500 (la regla de enPunto). Estricto como centesimasDeTexto: «-5», «5 %»,
   «8.8755», «1e1», «8,875» (¿8.875 u 8,875?) o vacío → null. */
export const milesimasDeTexto = (t: unknown): number | null => {
  const m = typeof t === "string" ? /^(\d{1,3})(?:\.(\d{1,3}))?$/.exec(enPunto(t, { decimales: 3 }) ?? "") : null;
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
   «5.» se lee 5.00 (como antes) y «5,5» son 5.50 (23 dic: pasa primero por enPunto, la misma regla de las cajas); «.» solo, «5.5.5» o «1.250» no.
   Guardián dineroEntradaEstricta. Sin «server-only» (este archivo lo usan las pantallas): son funciones puras. */
export type TextoBi = { es: string; en: string };
export const MONTO_MAX_CENTAVOS = 100_000_000;
export const MOTIVO_DEVOLUCION_MAX = 300;
export const MONTO_MAL: TextoBi = { es: "Escribe el monto en dólares: mayor que cero y con dos decimales como máximo (por ejemplo 5 o 5.25).",
  en: "Write the amount in dollars: more than zero and at most two decimals (for example 5 or 5.25)." };
export const centavosDeTexto = (escrito: unknown): number | null => {
  const t = enPunto(escrito, { dinero: true });
  if (t === null) return null;
  const x = String(t).trim().replace(/^\$\s*/, "");
  const m = /^(\d{1,3}(?:,\d{3})+|\d{1,9}|)(?:\.(\d{0,2}))?$/.exec(x);
  if (!m || (!m[1] && !m[2])) return null;
  const c = Number((m[1] || "0").replace(/,/g, "")) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  return Number.isSafeInteger(c) && c > 0 && c <= MONTO_MAX_CENTAVOS ? c : null;
};
export const centavosEnteros = (n: unknown): number | null => (typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= MONTO_MAX_CENTAVOS ? n : null);
const CONTROL = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
/* 24 dic · Un importe que escribe un negocio y se pasa de su límite se DICE y no se guarda: nunca se recorta. `c` y los límites, en centavos; `que` es el nombre del importe
   («El precio»). null = vale. La misma frase que Auto y Hogar (lib/oficios.ts limpiarOficio). Guardián importeSinRecorte. */
export const fueraDeTope = (que: TextoBi, c: number, max: number, min = 0): TextoBi | null => {
  const n = Math.round(c);
  if (Number.isNaN(n)) return { es: `${que.es}: escribe solo el número, por ejemplo 15 o 15.50.`, en: `${que.en}: write only the number, for example 15 or 15.50.` };
  if (n > max) return { es: `${que.es} llega hasta ${usd(max)}.`, en: `${que.en} goes up to ${usd(max)}.` };
  return n < min ? { es: `${que.es} no puede ser menos de ${usd(min)}.`, en: `${que.en} can’t be less than ${usd(min)}.` } : null;
};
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
export const esCeroTexto = (t: unknown): boolean => { const r = leerDinero(t); return r.ok && r.v === 0; };

/* 23 dic (ADM-10) · LA lectura de un número que escribe una persona (el equipo, un negocio o un cliente): dinero, porcentaje, entero y cantidad, con UNA regla en la
   pantalla y en el servidor. Vive AQUÍ; centavosDeTexto y sus parientes pasan por aquí. Nació de un fallo real: en
   Configuración «1,5» guardaba 15, porque se borraba la coma antes de leer. La regla (decidida el 23 dic):
   · la coma o el punto con 1 o 2 cifras detrás es decimal: «6,75» → 6.75, «12,5» → 12.50; «1,250», «1,250.50» y «1.250,50» llevan miles;
   · lo que se puede leer de dos maneras no se adivina, se pregunta: «1.250» y «0,250» en dinero, «1,250» en una cantidad de tres decimales;
   · no pasan las letras, los espacios por dentro, el signo donde no toca ni los decimales de más. Cada una con su frase ES/EN.
   En la caja: tecleo() quita solo las letras; se ve lo que se escribió y, debajo, lo ya leído («$6.75») o qué corregir (cajaDinero y cajaCantidad).
   centavosDe() y numeroDe() dan NaN cuando no se puede leer, NUNCA 0: NaN no pasa ninguna comparación ni ningún límite del servidor.
   Guardián numeroAmbiguo. Unidad: pruebas/unidad/numero-escrito.cjs. */
export type FraseNumero = { es: string; en: string };
export type Leido = { ok: true; v: number } | { ok: false; msg: FraseNumero };
/* min y max, en lo que se escribe (dólares, no centavos): lo que se pasa se RECHAZA con su frase, nunca se recorta. `cero: false` no deja escribir 0 (de fábrica el lector lo deja;
   en cajaDinero hay que decirlo). Lo normal: UN objeto de límites por campo, el mismo en la caja y en el servidor. */
export type LimitesNumero = { min?: number; max?: number; signo?: boolean; cero?: boolean };
type Lector = (t: unknown) => Leido;

const F = {
  vacio: { es: "Escribe el número.", en: "Write the number." },
  forma: { es: "Ese número no se entiende. Escríbelo así: 1250.50", en: "That number is not clear. Write it like this: 1250.50" },
  entero: { es: "Escribe un número entero: 15", en: "Write a whole number: 15" },
  espacios: { es: "Escribe el número sin espacios: 1500", en: "Write the number without spaces: 1500" },
  signo: { es: "Escribe el número sin signo: 15", en: "Write the number without a sign: 15" },
  letras: { es: "Escribe solo el número: 15", en: "Write only the number: 15" },
  cero: { es: "Escribe un número mayor que cero.", en: "Write a number greater than zero." },
  largo: { es: "Ese número es demasiado grande.", en: "That number is too big." },
} satisfies Record<string, FraseNumero>;
const decimalesDeMas = (n: number): FraseNumero => (n === 1 ? { es: "Escribe un decimal como máximo: 1.5", en: "Write at most one decimal: 1.5" }
  : n === 2 ? { es: "Escribe dos decimales como máximo: 1.25", en: "Write at most two decimals: 1.25" }
    : { es: `Escribe ${n} decimales como máximo.`, en: `Write at most ${n} decimals.` });
/* «1.250»: ¿1.25 o 1,250? Se dice cómo escribir cada una (la de miles, sin coma ni punto). */
const pregunta = (x: string, ent: string, dec: string): FraseNumero => {
  const d = `${ent || "0"}.${dec.replace(/0+$/, "")}`.replace(/\.$/, ""), m = String(Number(ent + dec)), miles = Number(m).toLocaleString("en-US");
  return { es: `¿${x} es ${d} o ${miles}? Escribe ${d} o ${m}.`, en: `Is ${x} ${d} or ${miles}? Write ${d} or ${m}.` };
};
const MILES = /^[1-9]\d{0,2}(?:([.,])\d{3})(?:\1\d{3})*$/;

/* Lo escrito (solo cifras, coma y punto) → su parte entera y sus decimales, o la frase. dec = cuántos decimales admite. */
function partes(x: string, dec: number): { ent: string; frac: string } | FraseNumero {
  const signos = x.replace(/\d/g, "");
  if (!signos) return { ent: x, frac: "" };
  const ult = signos[signos.length - 1]!, k = x.lastIndexOf(ult), a = x.slice(0, k), d = x.slice(k + 1);
  if (!a && !d) return F.forma;
  if (signos.includes(",") && signos.includes(".")) return MILES.test(a) && !a.includes(ult) ? { ent: a.split(/[.,]/).join(""), frac: d } : F.forma;
  if (signos.length > 1) return MILES.test(x) ? { ent: x.split(ult).join(""), frac: "" } : F.forma;
  if (d.length !== 3) return { ent: a, frac: d };
  const puedeMiles = MILES.test(x), cero = !Number(a);
  if (ult === ",") {
    if (dec >= 3) return puedeMiles ? pregunta(x, a, d) : { ent: a, frac: d };
    return puedeMiles ? { ent: a + d, frac: "" } : cero && a.length <= 1 && Number(d) ? pregunta(x, a, d) : F.forma;
  }
  return dec < 3 && puedeMiles ? pregunta(x, a, d) : { ent: a, frac: d };
}

/* Un número leído, en unidades de su último decimal (dinero: centavos), con su texto en punto; o su frase. min y max van en lo que se escribe (dólares). */
function leer(t: unknown, dec: number, o: LimitesNumero, dinero: boolean): { ok: true; escala: number; punto: string } | { ok: false; msg: FraseNumero } {
  const no = (msg: FraseNumero) => ({ ok: false as const, msg });
  if (typeof t !== "string" && typeof t !== "number") return no(F.vacio);
  let x = String(t).trim(), neg = false;
  if (!x) return no(F.vacio);
  if (o.signo) { const m = /^[+\-−]\s*/.exec(x); if (m) { neg = m[0][0] !== "+"; x = x.slice(m[0].length); } }
  if (dinero) x = x.replace(/^\$\s*/, "");
  if (/[\d.,]\s+[\d.,]/.test(x)) return no(F.espacios);
  if (/^[+\-−]/.test(x)) return no(F.signo);
  if (!/^[\d.,]+$/.test(x)) return no(F.letras);
  const p = partes(typeof t === "number" ? x.replace(/\.\d{3}$/, (d) => `${d}0`) : x, dec);   // un número ya es un número: 1.25 no se pregunta
  if ("es" in p) return no(p);
  const frac = typeof t === "number" ? p.frac.replace(/0+$/, "") : p.frac;
  if (dec === 0 && (frac || /[.,]$/.test(x))) return no(F.entero);
  if (frac.length > dec) return no(decimalesDeMas(dec));
  const escala = Number(`${p.ent || "0"}${frac.padEnd(dec, "0")}`) * (neg ? -1 : 1) || 0;
  if (!Number.isSafeInteger(escala)) return no(F.largo);
  if (o.cero === false && escala === 0) return no(F.cero);
  const pot = 10 ** dec, s = dinero ? "$" : "", bonito = (n: number) => `${n < 0 ? "-" : ""}${s}${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: dec })}`;
  const bajo = o.min != null && escala < Math.round(o.min * pot), alto = o.max != null && escala > Math.round(o.max * pot);
  if (bajo || alto) return no(o.min != null && o.max != null ? { es: `Escribe un número de ${bonito(o.min)} a ${bonito(o.max)}.`, en: `Write a number from ${bonito(o.min)} to ${bonito(o.max)}.` }
    : alto ? { es: `Escribe ${bonito(o.max!)} como máximo.`, en: `Write at most ${bonito(o.max!)}.` } : { es: `Escribe ${bonito(o.min!)} como mínimo.`, en: `Write at least ${bonito(o.min!)}.` });
  return { ok: true, escala, punto: `${neg ? "-" : ""}${p.ent}${frac ? `.${frac}` : /[.,]$/.test(x) ? "." : ""}` };
}
/* Lo escrito, pasado a punto y sin miles («$1.250,50» → «1250.50»), o null si no se lee. Para las lecturas estrictas que ya existían (centavosDeTexto, centesimasDeTexto,
   milesimasDeTexto): primero pasa por esta regla y después cada una aplica su severidad de siempre. */
export const enPunto = (t: unknown, o: { decimales?: number; dinero?: boolean } = {}): string | null => { const r = leer(t, o.decimales ?? 2, {}, o.dinero === true); return r.ok ? r.punto : null; };

/* Dólares escritos → centavos enteros. Los límites, en dólares. */
export const leerDinero = (t: unknown, o: LimitesNumero = {}): Leido => { const r = leer(t, 2, o, true); return r.ok ? { ok: true, v: r.escala } : r; };
/* Centavos que YA leyó la pantalla con leerDinero (el borrador de un evento los guarda así) y llegan como número: enteros y dentro de sus límites (en dólares), o se dice. Nunca se recortan. */
export const leerCentavos = (v: unknown, o: LimitesNumero = {}): Leido => (typeof v === "number" && Number.isSafeInteger(v) ? leerDinero(v / 100, o) : { ok: false, msg: F.vacio });
/* Los límites de lo que se escribe en la app y mira también el servidor, UNA vez cada uno (en dólares). */
/* Lo que se contesta cuando una pantalla abierta antes de una versión manda un monto en la forma vieja (otra unidad con el mismo nombre). */
export const PANTALLA_VIEJA: FraseNumero = { es: "Hay una versión nueva de esta pantalla. Recárgala y escribe el monto otra vez.", en: "There is a new version of this screen. Reload it and type the amount again." };
export const LIM_NUM = {
  propina: { min: 0, max: 100 }, ayuda: { max: 10000, cero: false }, plato: { max: 10000, cero: false }, opcion: { max: 1000 }, carta: { min: 0.01, max: 1000 }, cartaOpcion: { min: 0, max: 1000 }, servicio: { max: 10000 }, servicioFe: { max: 30000 },
  boleto: { min: 0, max: 500 }, boletoVenta: { min: 1, max: 500 }, boletos: { min: 0, max: 5000 }, mesaMin: { min: 20, max: 3000 }, mesaDep: { min: 5, max: 3000 }, extraEvt: { min: 1, max: 1000 },
  costoCasa: { max: 1000000 }, cobertura: { max: 100000000, cero: false },
} satisfies Record<string, LimitesNumero>;
/* Dólares enteros (precios que la plataforma guarda sin centavos) → centavos: «45» y «45.00» pasan; «45.50» se dice, no se redondea. */
export const leerDolares = (t: unknown, o: LimitesNumero = {}): Leido => { const r = leerDinero(t, o); return r.ok && r.v % 100 ? { ok: false, msg: { es: "Escribe dólares enteros, sin centavos: 15", en: "Write whole dollars, with no cents: 15" } } : r; };
/* Un decimal (peso, millas, grado): hasta `decimales` cifras después del punto. */
export const leerDecimal = (t: unknown, o: LimitesNumero & { decimales?: number } = {}): Leido => { const d = o.decimales ?? 2, r = leer(t, d, o, false); return r.ok ? { ok: true, v: r.escala / 10 ** d } : r; };
/* Un porcentaje como se escribe («8.875» → 8.875): de 0 a 100 si no se dice otra cosa. */
export const leerPorcentaje = (t: unknown, o: LimitesNumero & { decimales?: number } = {}): Leido => leerDecimal(t, { min: 0, max: 100, ...o });
export const leerEntero = (t: unknown, o: LimitesNumero = {}): Leido => { const r = leer(t, 0, o, false); return r.ok ? { ok: true, v: r.escala } : r; };

/* Lo que se deja en la caja al teclear: se van las letras; la coma, el punto, el signo y los espacios se quedan para que se vea el error (nunca «1,5» → «15»). */
export const tecleo = (v: string): string => v.replace(/[^\d.,$+\-−\s]/g, "").slice(0, 20);
/* La frase de lo mal escrito (undefined si está bien o todavía vacío: eso lo dice cada pantalla). Sirve al lado de la caja y en el servidor. */
export const malEscrito = (E2: (es: string, en: string) => string, t: unknown, lector: Lector): string | undefined => {
  if (t == null || String(t).trim() === "") return undefined;
  const r = lector(t);
  return r.ok ? undefined : E2(r.msg.es, r.msg.en);
};
/* El número para la cuenta de la pantalla: `vacio` si no se escribió nada (NaN si no se dice) y NaN si está mal escrito. */
export const numeroDe = (t: unknown, lector: Lector, vacio: number = NaN): number => {
  if (t == null || String(t).trim() === "") return vacio;
  const r = lector(t);
  return r.ok ? r.v : NaN;
};
export const centavosDe = (t: unknown, vacio: number = NaN): number => numeroDe(t, leerDinero, vacio);
export const enteroDe = (t: unknown, vacio: number = NaN): number => numeroDe(t, leerEntero, vacio);
/* El «no» de una acción cuando algo se escribió mal: la primera frase, o null si todo se lee. Va antes de llamar al servidor y también dentro de él. */
export const primerMal = (...L: readonly (readonly [unknown, Lector])[]): FraseNumero | null => {
  for (const [t, lector] of L) { if (t == null || String(t).trim() === "") continue; const r = lector(t); if (!r.ok) return r.msg; }
  return null;
};
/* Lo mismo, ya con la forma del «no» de las acciones del panel: `noSiMal([x.precio, leerDinero]) ?? guardar(…)` no manda nada si algo está mal escrito. */
export const noSiMal = (...L: readonly (readonly [unknown, Lector])[]): Promise<{ ok: false; mensaje: FraseNumero }> | null => {
  const m = primerMal(...L);
  return m ? Promise.resolve({ ok: false as const, mensaje: m }) : null;
};

/* ── Las cajas · lo que piden <CampoDinero> y <CampoCantidad> de @tolatino/ui (y los bloques «dinero» y «cantidad» de PanelBloques): lo escrito se ve tal cual y debajo sale
   lo ya leído o qué corregir, con el MISMO lector del servidor. */
type E2Fn = (es: string, en: string) => string;
type LeidoCaja = { ok: boolean; t: string } | null;
/* `val` es SIEMPRE el texto escrito, guardado como texto en el estado de la pantalla; nunca se repinta desde el número ya leído (en Eventos «6.75» perdía el punto y quedaba en
   $500). El texto de partida de un precio guardado: textoDeCentavos(1250) → «12.50». */
export const textoDeCentavos = (c: number | null | undefined): string => (c == null || !Number.isFinite(c) ? "" : c % 100 ? (c / 100).toFixed(2) : String(c / 100));
type CajaBase = { k: string; val: string; onChange: (v: string) => void; ph?: string; help?: string; lock?: boolean };
const leidoDe = (E2: E2Fn, val: string, lector: Lector, fmt: (v: number) => string): LeidoCaja => {
  if (!String(val ?? "").trim()) return null;
  const r = lector(val);
  return r.ok ? { ok: true, t: E2(`Se lee ${fmt(r.v)}`, `Reads as ${fmt(r.v)}`) } : { ok: false, t: E2(r.msg.es, r.msg.en) };
};
/* `cero` se dice siempre: ¿vale $0 aquí? `enteros`: dólares sin centavos (el servidor, leerDolares). */
export const cajaDinero = (E2: E2Fn, { enteros, min, max, signo, cero, ...b }: CajaBase & LimitesNumero & { cero: boolean; enteros?: boolean }) => ({ type: "dinero" as const, ...b, onChange: (v: string) => b.onChange(tecleo(v)),
  leido: leidoDe(E2, b.val, (t) => (enteros ? leerDolares : leerDinero)(t, { min, max, signo, cero }), usd) });
/* `decimales`: 0 = entero (de fábrica 2). `suf`: la unidad («lb», «%», «mi»). */
export const cajaCantidad = (E2: E2Fn, { decimales = 2, min, max, signo, cero, ...b }: CajaBase & LimitesNumero & { decimales?: number; suf?: string }) => ({ type: "cantidad" as const, ...b, entero: decimales === 0, onChange: (v: string) => b.onChange(tecleo(v)),
  leido: leidoDe(E2, b.val, (t) => (decimales === 0 ? leerEntero(t, { min, max, signo, cero }) : leerDecimal(t, { min, max, signo, cero, decimales })), (v) => `${v.toLocaleString("en-US", { maximumFractionDigits: decimales })}${b.suf ? ` ${b.suf}` : ""}`) });

/* ── Un precio YA guardado que cambia diez veces o más (arriba o abajo; un punto corrido es justo diez) se confirma enseñando el antes y el después. El servidor contesta `confirma` y solo guarda si la
   pantalla le devuelve ESA lista: el mismo campo, el mismo antes y el mismo después. Sin precio guardado (null o 0) no hay nada que comparar; dejarlo en $0 sí se confirma. */
export type CambioPrecio = { campo: string; nombre?: FraseNumero; antes: number; ahora: number };
export type PideConfirmar = { ok: false; mensaje: FraseNumero; confirma: CambioPrecio[] };
export const cambioGrande = (antes: number | null | undefined, ahora: number): boolean => antes != null && antes > 0 && (ahora >= antes * 10 || ahora * 10 <= antes);
/* Lo de ahora con lo de antes, uno a uno: por su nombre y, si el nombre cambió, por orden entre los que quedaron sueltos (renombrar y agregar a la vez no se salta la confirmación). */
export const parejas = <A, B>(ahora: readonly A[], antes: readonly B[], nombre: (x: A | B) => string): (B | undefined)[] => {
  const L = ahora.map((x) => antes.find((y) => nombre(y) === nombre(x))), libres = antes.filter((y) => !L.includes(y));
  return L.map((y) => y ?? libres.shift());
};
export const pideConfirmar = (L: readonly { campo: string; nombre?: FraseNumero; antes: number | null | undefined; ahora: number }[], confirmado: unknown): PideConfirmar | null => {
  const ya = Array.isArray(confirmado) ? (confirmado as Partial<CambioPrecio>[]) : [];
  const confirma = L.filter((x) => cambioGrande(x.antes, x.ahora)).map((x) => ({ campo: x.campo, ...(x.nombre ? { nombre: x.nombre } : {}), antes: x.antes as number, ahora: x.ahora }));
  if (confirma.every((x) => ya.some((y) => y?.campo === x.campo && y.antes === x.antes && y.ahora === x.ahora))) return null;
  const cambios = (en: boolean) => confirma.slice(0, 3).map((x) => `${x.nombre ? `${en ? x.nombre.en : x.nombre.es}: ` : ""}${usd(x.antes)} → ${usd(x.ahora)}`).join(" · ");
  return { ok: false, confirma, mensaje: { es: `El precio cambia diez veces o más (${cambios(false)}). Confírmalo para guardar.`, en: `The price changes ten times or more (${cambios(true)}). Confirm it to save.` } };
};
/* La parte de la pantalla, sin hooks: `estado` y `poner` son donde la pantalla guarda su estado; `huella`, lo escrito ahora (si cambia, la confirmación de antes ya no se ve).
   con(f) manda el guardado y, si el servidor pide confirmar, lo recuerda; bloques(correr) enseña el antes y el después con «Sí, guardar» y «Corregir». */
export type EstadoConfirma = { huella: string; L: CambioPrecio[]; f: (ok: CambioPrecio[] | null) => Promise<unknown> } | null | undefined;
export const confirmaPrecio = (E2: E2Fn, o: { estado: EstadoConfirma; poner: (e: EstadoConfirma) => void; huella: string }) => {
  const manda = async <R>(f: (ok: CambioPrecio[] | null) => Promise<R>, ok: CambioPrecio[] | null): Promise<R> => {
    const r = await f(ok), L = (r as { ok?: boolean; confirma?: CambioPrecio[] } | null)?.confirma;
    o.poner(Array.isArray(L) && L.length ? { huella: o.huella, L, f } : null);
    return r;
  };
  const e = o.estado && o.estado.huella === o.huella ? o.estado : null;
  return {
    con: <R>(f: (ok: CambioPrecio[] | null) => Promise<R>): Promise<R> => manda(f, null),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    bloques: (correr: (f: () => Promise<any>) => unknown) => (!e ? [] : [
      { type: "note" as const, tone: "warn" as const, icon: "warning", ver: true, t: E2("Este precio cambia diez veces o más. ¿Es correcto?", "This price changes ten times or more. Is it right?") },
      { type: "kv" as const, cols: 1, items: e.L.map((x) => ({ k: x.nombre ? E2(x.nombre.es, x.nombre.en) : E2("ANTES → DESPUÉS", "BEFORE → AFTER"), v: `${usd(x.antes)} → ${usd(x.ahora)}` })) },
      { type: "acts" as const, items: [{ l: E2("Sí, guardar", "Yes, save"), v: "primary" as const, onClick: () => void correr(() => manda(e.f, e.L)) }, { l: E2("Corregir", "Fix it"), v: "secondary" as const, onClick: () => o.poner(null) }] },
    ]),
  };
};
/* Donde no hay lugar para esa nota (la hoja «Confirmar con motivo» del Super Admin): el primer «Guardar» enseña el antes y el después, y el segundo, con el MISMO monto, lo confirma. */
export const confirmaAlRepetir = () => {
  let L: CambioPrecio[] | null = null;
  return async <R>(f: (ok: CambioPrecio[] | null) => Promise<R>): Promise<R> => { const r = await f(L); L = (r as { confirma?: CambioPrecio[] } | null)?.confirma ?? null; return r; };
};
