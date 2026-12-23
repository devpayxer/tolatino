/* 23 dic (ADM-10) · LA lectura de un número que escribe una persona (el equipo o un negocio): dinero, porcentaje, entero y decimal, con UNA regla en la pantalla y en
   el servidor. Nació de un fallo real: en Configuración «1,5» guardaba 15 y «12,5» guardaba 125, porque se borraba la coma antes de leer. Ahora lo ambiguo se
   rechaza, no se adivina:
   · pasa: «1500», «1,500», «1,500.50» (coma de miles bien puesta, grupos de 3), «$» delante en dinero y espacios alrededor.
   · no pasa: «1,5», «12,50», «1.500,00», «1 500», «15.005» en dinero, letras, y el signo donde no toca. Cada una con su frase ES/EN.
   En la caja: tecleo() quita solo las letras; la coma y el punto se quedan como se escribieron, y malEscrito() dice al lado qué corregir.
   centavosDe() y numeroDe() dan NaN cuando no se puede leer, NUNCA 0: NaN no pasa ninguna comparación ni ningún límite del servidor.
   Sin importaciones (vale en el navegador y en el servidor). Guardián numeroAmbiguo. Unidad: pruebas/unidad/numero-escrito.cjs. */
export type FraseNumero = { es: string; en: string };
export type Leido = { ok: true; v: number } | { ok: false; msg: FraseNumero };
export type LimitesNumero = { min?: number; max?: number; signo?: boolean };
type Lector = (t: unknown) => Leido;

const F = {
  vacio: { es: "Escribe el número.", en: "Write the number." },
  coma: { es: "Escribe el número con punto, sin coma: 1.5", en: "Write the number with a point, not a comma: 1.5" },
  puntos: { es: "Escribe el número con un solo punto: 1.5", en: "Write the number with a single point: 1.5" },
  entero: { es: "Escribe un número entero, sin punto ni coma: 15", en: "Write a whole number, with no point or comma: 15" },
  espacios: { es: "Escribe el número sin espacios: 1500", en: "Write the number without spaces: 1500" },
  signo: { es: "Escribe el número sin signo: 15", en: "Write the number without a sign: 15" },
  letras: { es: "Escribe solo el número: 15", en: "Write only the number: 15" },
  largo: { es: "Ese número es demasiado grande.", en: "That number is too big." },
} satisfies Record<string, FraseNumero>;
const decimalesDeMas = (n: number): FraseNumero => (n === 1 ? { es: "Escribe un decimal como máximo: 1.5", en: "Write at most one decimal: 1.5" }
  : n === 2 ? { es: "Escribe dos decimales como máximo: 1.25", en: "Write at most two decimals: 1.25" }
    : { es: `Escribe ${n} decimales como máximo.`, en: `Write at most ${n} decimals.` });

/* Un número leído, en unidades de su último decimal (dinero: centavos), o su frase. min y max van en lo que se escribe (dólares, no centavos). */
function leer(t: unknown, dec: number, o: LimitesNumero, dinero: boolean): { ok: true; escala: number } | { ok: false; msg: FraseNumero } {
  const no = (msg: FraseNumero) => ({ ok: false as const, msg });
  if (typeof t !== "string" && typeof t !== "number") return no(F.vacio);
  let x = String(t).trim(), neg = false;
  if (!x) return no(F.vacio);
  if (o.signo) { const m = /^[+\-−]\s*/.exec(x); if (m) { neg = m[0][0] !== "+"; x = x.slice(m[0].length); } }
  if (dinero) x = x.replace(/^\$\s*/, "");
  if (/[\d.,]\s+[\d.,]/.test(x)) return no(F.espacios);
  if (/^[+\-−]/.test(x)) return no(F.signo);
  if (!/^[\d.,]+$/.test(x)) return no(F.letras);
  const miles = /^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d*)?$/.test(x);
  if (dec === 0 && (x.includes(".") || (x.includes(",") && !miles))) return no(F.entero);
  if (x.includes(",") && !miles) return no(F.coma);
  const m = /^(\d*)(?:\.(\d*))?$/.exec(miles ? x.split(",").join("") : x);
  if (!m || (!m[1] && !m[2])) return no(F.puntos);
  const frac = m[2] ?? "";
  if (frac.length > dec) return no(decimalesDeMas(dec));
  const escala = Number(`${m[1] || "0"}${frac.padEnd(dec, "0")}`) * (neg ? -1 : 1) || 0;
  if (!Number.isSafeInteger(escala)) return no(F.largo);
  const pot = 10 ** dec, s = dinero ? "$" : "", bonito = (n: number) => `${n < 0 ? "-" : ""}${s}${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: dec })}`;
  const bajo = o.min != null && escala < Math.round(o.min * pot), alto = o.max != null && escala > Math.round(o.max * pot);
  if (bajo || alto) return no(o.min != null && o.max != null ? { es: `Escribe un número de ${bonito(o.min)} a ${bonito(o.max)}.`, en: `Write a number from ${bonito(o.min)} to ${bonito(o.max)}.` }
    : alto ? { es: `Escribe ${bonito(o.max!)} como máximo.`, en: `Write at most ${bonito(o.max!)}.` } : { es: `Escribe ${bonito(o.min!)} como mínimo.`, en: `Write at least ${bonito(o.min!)}.` });
  return { ok: true, escala };
}

/* Dólares escritos → centavos enteros. Los límites, en dólares. */
export const leerDinero = (t: unknown, o: LimitesNumero = {}): Leido => { const r = leer(t, 2, o, true); return r.ok ? { ok: true, v: r.escala } : r; };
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
