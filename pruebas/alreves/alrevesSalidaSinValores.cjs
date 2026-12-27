// Prueba al revés de salidaSinValores (24 dic · Seguridad · S-75): se mete cada defecto, el guardián debe fallar en ese archivo; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'salidaSinValores';
const E = 'apps/web/lib/errores/', L = E + 'rutas-con-codigo.ts', T = E + 'tapar.ts', S = E + 'salida.ts', N = 'apps/web/lib/nativo/reporte.ts', I = 'apps/web/instrumentation.ts', X = 'apps/web/lib/contar-toque.ts';
const casos = [
  // Las rutas con código.
  [T, 'return rutaTapada(ruta, (s) =>', 'return rutaTapada("/zz" + ruta, (s) =>', 'la ruta sin mirar la lista'],
  [L, 'i >= x.codigo || tapa(s)', 'i === x.codigo || tapa(s)', 'solo el primer tramo de detrás'],
  [L, 'i >= x.codigo || tapa(s)', 'tapa(s)', 'solo por su forma'],
  [L, 'p = decodeURIComponent(p)', 'p = String(p)', 'lo codificado sin leer'],
  [L, 't[i]!.toLowerCase() === y', 't[i]! === y + "/"', 'ninguna ruta casa'],
  [N, 'rutaTapada(ruta, (s) => /\\d/.test(s)).slice(0, 80)', 'ruta.split("?")[0]!.replace(/\\/[^/]*\\d[^/]*/g, "/:n").slice(0, 80)', 'el registro técnico, solo por su forma'],
  [X, 'export function ', 'export const RUTAS_CON_CODIGO = ["envio"];\nexport function ', 'otra lista'],
  // El texto.
  [T, 'sinCodigos(sinFilas(t))', 'sinFilas(t)', 'el código en el texto'],
  [T, 'sinCodigos(sinFilas(t))', 'sinCodigos(t)', 'los valores de una fila'],
  [T, '(ARCHIVO.test(x) ? m : `${r}:token`)', '`${r}:token`', 'los archivos del sitio, tapados'],
  [T, '|\\bfailing row contains \\(', '', 'la fila que no cumple'],
  [T, '.at(-1) : undefined', '.at(-1) ?? [...dentro.matchAll(/\\)/g)][0] : undefined', 'hasta el primer paréntesis'],
  // La salida.
  [S, '"code", "severity"', '"code", "detail", "where", "severity"', 'el detalle, en la lista de campos'],
  [S, '"code", "severity", "schema", "table", "column", "constraint"', '"severity", "schema"', 'sin el código, la tabla ni la restricción'],
  [S, 'if (esError(v)) { const t', 'if (false as boolean) { const t', 'el error, entero'],
  [S, 'let t = taparError(cabeza, 4000) + (desde < 0 ? "" : taparError(pila.slice(desde), 16_384));', 'let t = taparError(cabeza, 4000);', 'sin su stack'],
  [S, 'let t = taparError(cabeza, 4000)', 'let t = cabeza + ` ${String(x.detail)}`', 'el mensaje sin tapar'],
  [S, 'if (x.cause !== undefined && x.cause !== null)', 'if (d > 9)', 'sin su causa'],
  [S, 'if (typeof v === "string") return sinValores(v);', 'if (typeof v === "string") return v;', 'los textos sueltos'],
  [S, '["error", "warn", "log", "info", "debug"]', '["error"]', 'solo console.error'],
  [S, 'if (esError(v)) { const t', 'if (esError(v)) { delete (v as { detail?: string }).detail; const t', 'el error, cambiado'],
  [I, '(await import("./lib/errores/salida")).ponerSalida();', '(await import("./lib/errores/salida"));', 'nadie la pone'],
  [X, 'export function ', 'export const zzS = (x: string) => process.stderr.write(x);\nexport function ', 'otro camino a la salida'],
];
let bien = 0;
// El fallo tiene que ser en el archivo tocado: un rojo de otro archivo no cuenta como cazado.
const correr = (f) => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}] ${f}`)) ?? ''; } };
for (const [f, a, b, que] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(f); } finally { fs.writeFileSync(ruta, orig); }
  console.log(`  ${r ? '✓' : '✗'} ${G} al revés (${path.basename(f)}: ${que})${r ? ' → ' + r.trim().slice(0, 120) : ''}`); if (r) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
