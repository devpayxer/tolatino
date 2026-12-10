// Prueba al revés de entornoUnaLectura (10 dic, LAUNCH «TOLATINO_ENTORNO sin valor cae a "local"»): LA lectura del entorno es lib/entorno.ts y falla
// cerrada. Se inyecta cada defecto, el guardián debe fallar con SU mensaje; se restaura. Los controles (un cambio inocente) NO deben hacerlo fallar.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
const EN = 'apps/web/lib/entorno.ts', INS = 'apps/web/instrumentation.ts', LI = 'apps/web/lib/link-ip.ts', CU = 'apps/web/lib/cuenta.ts', CI = 'apps/web/lib/cifrado.ts',
  RE = 'apps/web/lib/reparto-envios.ts', AP = 'apps/web/app/(app)/n/[id]/apartar/acciones.ts', SA = 'apps/web/app/api/salud/route.ts', OP = 'apps/web/lib/origen-pruebas.ts',
  DB = 'apps/web/lib/db.ts', MW = 'apps/web/middleware.ts', CSP = 'apps/web/lib/csp.ts', CA = 'infra/produccion/compose-app.yml', AL = 'apps/web/lib/sistema/alertas.ts';
// [guardián, archivo, texto, defecto, qué es, debe caer]
const casos = [
  // La regla, ejecutada.
  ['entornoUnaLectura', EN, '  if (nodeEnv !== "production" && (v === "" || v === "local")) return', '  if (v === "" || v === "local") return', 'sin valor es «local» también en un servidor construido (lo de antes)', true],
  ['entornoUnaLectura', EN, 'const DE_SERVIDOR: Record<string, Entorno> = { pruebas: "pruebas", produccion: "produccion", ensayo: "produccion" };', 'const DE_SERVIDOR: Record<string, Entorno> = { pruebas: "pruebas", produccion: "produccion", ensayo: "pruebas" };', 'el ensayo con los simuladores del sandbox', true],
  ['entornoUnaLectura', EN, 'const DE_SERVIDOR: Record<string, Entorno> = { pruebas: "pruebas", produccion: "produccion", ensayo: "produccion" };', 'const DE_SERVIDOR: Record<string, Entorno> = { pruebas: "pruebas", produccion: "produccion" };', '«ensayo» no se conoce (el servidor del ensayo no arrancaría)', true],
  ['entornoUnaLectura', EN, '    problema: v === "" ? "TOLATINO_ENTORNO sin valor en un servidor"', '    problema: v === "" ? null', 'un servidor sin entorno conocido se trata como producción pero sin problema (arranca igual)', true],
  ['entornoUnaLectura', EN, '  if (r.problema) throw new Error(', '  if (r.problema && false) throw new Error(', 'el candado de arranque no se niega', true],
  ['entornoUnaLectura', EN, 'export const ENTORNO: Entorno = entornoActual();', 'export const ENTORNO: Entorno = (process.env.TOLATINO_ENTORNO as Entorno) || "local";', 'ENTORNO vuelve a caer a «local»', true],
  ['entornoUnaLectura', EN, 'import "server-only";\n', 'import "server-only";\nimport { db } from "./db";\n', 'lib/entorno.ts importa algo (las pruebas ya no lo cargan real)', true],
  ['entornoUnaLectura', INS, '    try { (await import("./lib/entorno")).exigirEntorno(); } catch (e) { console.error(String((e as Error)?.message ?? e)); process.exit(1); }\n', '', 'register() sin el candado del entorno', true],
  ['entornoUnaLectura', INS, 'console.error(String((e as Error)?.message ?? e)); process.exit(1); }', 'console.error(String((e as Error)?.message ?? e)); }', 'el candado avisa pero el servidor arranca igual', true],
  ['entornoUnaLectura', CA, '      TOLATINO_ENTORNO: produccion\n', '      TOLATINO_ENTORNO: ${TOLATINO_ENTORNO:-}\n', 'la app de producción toma el entorno de afuera', true],
  // La clase: nadie más la lee (lo que había el 10 dic).
  ['entornoUnaLectura', LI, '  if (!red && entornoActual() === "produccion") return', '  if (!red && process.env.TOLATINO_ENTORNO === "produccion") return', 'link-ip: «=== "produccion"» a mano (sin la variable, sin tope)', true],
  ['entornoUnaLectura', CU, '  return entornoActual() === "produccion" ? SIN_IP : null;', '  return process.env.TOLATINO_ENTORNO === "produccion" ? SIN_IP : null;', 'cuenta: la IP de producción a mano', true],
  ['entornoUnaLectura', CI, '  if (entornoActual() === "produccion") throw', '  if (process.env.TOLATINO_ENTORNO === "produccion") throw', 'cifrado: sin la variable, la llave de datos del sandbox', true],
  ['entornoUnaLectura', RE, 'import { ENTORNO } from "./entorno";\n', 'const ENTORNO = process.env.TOLATINO_ENTORNO ?? "pruebas";\n', 'reparto-envios: «?? "pruebas"» (registros de producción marcados de prueba)', true],
  ['entornoUnaLectura', AP, '  return apartar(u.id, f, ENTORNO, await ipCliente());', '  return apartar(u.id, f, process.env.TOLATINO_ENTORNO ?? "pruebas", await ipCliente());', 'una acción pasa el entorno a mano', true],
  ['entornoUnaLectura', SA, '    entorno: ENTORNO_NOMBRE,', '    entorno: process.env["TOLATINO_ENTORNO"] ?? "desconocido",', 'salud lo lee con corchetes', true],
  ['entornoUnaLectura', AL, 'const ENT = () => (entornoActual() === "produccion" ? "produccion" : "pruebas");', 'const ENT = () => (process.env.TOLATINO_ENTORNO === "produccion" ? "produccion" : "pruebas");', 'alertas: sin la variable, las de producción quedan como de pruebas', true],
  ['entornoUnaLectura', OP, '  if (process.env.TOLATINO_ENTORNO !== "pruebas" || !v) return null;', '  if (process.env.TOLATINO_ENTORNO === "produccion" || !v) return null;', 'origen-pruebas: falla abierta (sin la variable, el simulador vale)', true],
  ['entornoUnaLectura', DB, 'const ANOTAR = process.env.TOLATINO_ENTORNO === "pruebas" ?', 'const ANOTAR = process.env.TOLATINO_ENTORNO !== "produccion" ?', 'db: anota consultas sin la variable', true],
  ['entornoUnaLectura', CSP, 'export const esSandbox = (entorno: string | undefined) => entorno === "pruebas";', 'export const esSandbox = (entorno: string | undefined) => entorno !== "produccion";', 'esSandbox falla abierta (sin la variable, la CSP del sandbox)', true],
  ['entornoUnaLectura', 'scripts/compa/bateria/correr.mjs', '  if (v === "pruebas" || v === "local") return true;\n  return v === "" && env.NODE_ENV !== "production";', '  return v !== "produccion";', 'la batería vuelve a fallar abierta (solo se niega con «produccion»)', true],
  ['entornoUnaLectura', 'scripts/compa/bateria/correr.mjs', '  if (!entornoPermite(process.env)) salir(', '  if (false && !entornoPermite(process.env)) salir(', 'la batería no pregunta', true],
  // Controles.
  ['entornoUnaLectura', OP, '  if (process.env.TOLATINO_ENTORNO !== "pruebas" || !v) return null;', '  if (process.env.TOLATINO_ENTORNO !== "pruebas" || !v) return null; // control', 'control: un comentario en la cerrada', false],
  ['entornoUnaLectura', MW, '  if (esSandbox(process.env.TOLATINO_ENTORNO) && !res.headers.has("location"))', '  if (esSandbox(process.env.TOLATINO_ENTORNO) && !res.headers.has("location") /* TOLATINO_ENTORNO */)', 'control: la variable nombrada en un comentario', false],
];
let bien = 0, total = 0;
const correr = (g) => { try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; } };
for (const [g, f, a, b, que, cae] of casos) {
  const ruta = path.join(R, f); total++;
  if (!fs.existsSync(ruta)) { console.log(`  ✗ no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  const ok = r[0] === cae;
  console.log(`  ${ok ? '✓' : '✗'} ${g} ${cae ? 'al revés' : 'control'} (${f.split('/').pop()}: ${que})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`); if (ok) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
