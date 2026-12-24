import "server-only";
import { inspect } from "node:util";
import { sinValores, taparError } from "./tapar";

/* Seguridad · S-75 · Lo que el proceso escribe en su salida (la del contenedor). Next y las rutas anotan un error con console.error(err), con todos sus campos;
   aquí, antes de escribirlo, de un error queda el motivo: su nombre y su mensaje (tapado), su stack y los campos de esta lista (el código, la tabla, la
   restricción…). Cualquier otro campo no se escribe. Los textos sueltos pasan por sinValores (tapar.ts). No usa la base: con la base caída, el motivo sale igual.
   Lo pone instrumentation.ts al arrancar, en el proceso de Node; el error en sí no se toca (quien lo atrapa lo lee entero). Guardián salidaSinValores. */
const CAMPOS = ["code", "severity", "schema", "table", "column", "constraint", "routine", "hint", "errno", "syscall", "type", "statusCode", "digest"] as const;
const METODOS = ["error", "warn", "log", "info", "debug"] as const;
const HONDO = 4;

const esError = (v: unknown): v is Error => v instanceof Error || Object.prototype.toString.call(v) === "[object Error]"
  || (!!v && typeof v === "object" && typeof (v as Error).message === "string" && typeof (v as Error).stack === "string");

/* Un error, en texto: nombre y mensaje tapados, su stack, sus campos y, si los trae, su causa y los que junta (AggregateError). */
export function textoDeError(e: Error, d = 0): string {
  const x = e as Error & Record<string, unknown> & { cause?: unknown; errors?: unknown };
  const pila = typeof x.stack === "string" ? x.stack : "", msg = String(x.message ?? ""), en = pila.indexOf(msg), tras = en < 0 ? 0 : en + msg.length;
  const k = pila.slice(tras).search(/(?:^|\n)\s+at /), desde = k < 0 ? -1 : tras + k;
  const cabeza = pila && en >= 0 ? (desde < 0 ? pila : pila.slice(0, desde)) : `${String(x.name ?? "Error")}: ${msg}`;
  let t = taparError(cabeza, 4000) + (desde < 0 ? "" : taparError(pila.slice(desde), 16_384));
  const campos = CAMPOS.flatMap((k) => { const v = x[k]; return typeof v === "number" ? [`${k}: ${v}`] : typeof v === "string" && v ? [`${k}: ${/^[\w.:-]{1,64}$/.test(v) ? v : taparError(v, 200)}`] : []; });
  if (campos.length) t += `\n  { ${campos.join(", ")} }`;
  if (d < HONDO) {
    if (x.cause !== undefined && x.cause !== null) t += `\n  [causa] ${aTexto(x.cause, d + 1)}`;
    if (Array.isArray(x.errors)) for (const y of x.errors.slice(0, 5)) t += `\n  [error] ${aTexto(y, d + 1)}`;
  }
  return t;
}
const aTexto = (v: unknown, d: number): string => (esError(v) ? textoDeError(v, d) : typeof v === "string" ? taparError(v, 4000) : sinValores(inspect(limpio(v, d), { depth: HONDO })));

/* Un valor cualquiera de los que se anotan: los errores en texto (también dentro de una lista o un objeto) y los textos sin valores; lo demás, igual. */
export function limpio(v: unknown, d = 0): unknown {
  if (typeof v === "string") return sinValores(v);
  if (!v || typeof v !== "object") return v;
  if (esError(v)) { const t = textoDeError(v, d); return d ? { [inspect.custom]: () => t } : t; } // dentro de otra cosa, sin comillas
  if (d >= HONDO) return "[…]";
  if (Array.isArray(v)) return v.map((x) => limpio(x, d + 1));
  const p = Object.getPrototypeOf(v) as unknown;
  if (p === Object.prototype || p === null) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limpio(x, d + 1)]));
  return sinValores(inspect(v, { depth: 2 }));
}

const PUESTA = Symbol.for("tolatino.salida");
export function ponerSalida(c: Console = console): void {
  const g = c as Console & { [PUESTA]?: boolean };
  if (g[PUESTA]) return;
  g[PUESTA] = true;
  for (const m of METODOS) {
    const antes = c[m].bind(c) as (...a: unknown[]) => void;
    c[m] = (...a: unknown[]) => {
      let b: unknown[];
      // Si algo no se deja leer, el motivo sale igual: el mensaje, tapado.
      try { b = a.map((x) => limpio(x)); } catch { b = a.map((x) => { try { return taparError(String((x as Error)?.message ?? x), 4000); } catch { return "[no se pudo leer]"; } }); }
      // Un texto que no lo era (un error) no es una plantilla: su «%» no se interpreta.
      if (typeof a[0] !== "string" && typeof b[0] === "string") antes("%s", ...b); else antes(...b);
    };
  }
}
