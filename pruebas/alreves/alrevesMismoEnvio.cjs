// Prueba al revés de mismoEnvio (S-119, 24 dic; guardianes/fragmentos/mismo-envio.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final todo queda
// limpio. Solo textos (sin base). Lo que pasa de verdad en el servidor, con dos peticiones a la vez: pruebas/e2e/mismo-envio.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'mismoEnvio', L = 'apps/web/lib/', C = L + 'cobros.ts';
const CANDADO = /^ *await c\.query\(`select pg_advisory_xact_lock\(hashtextextended\('intento:' .*\n/m, SIN = 'sin tomar antes un candado';
const casos = [
  ...['citas', 'visitas', 'citas-salud', 'citas-pro', 'inscripciones', 'planes', 'evento-privado', 'visitas-inm', 'reparto-envios', 'reservas'].map((f) => [`${L}${f}.ts`, CANDADO, '', SIN]),
  [L + 'viajes.ts', /^ *await c\.query\(`select pg_advisory_xact_lock\(hashtextextended\('intento:' .*\n/m, '', SIN],
  [L + 'rentas.ts', /(?:^ *await c\.query\(`select pg_advisory_xact_lock\(hashtextextended\('(?:rentar|intento):' .*\n){2}/m, '', SIN], // dos candados: el de la persona y el del envío
  [L + 'pedir.ts', /^ *const ya = await c\.query<\{ number: string \}>\(`select number from operations where user_id = \$1 and client_key = \$2`.*\n/m, '', 'no mira si ese envío ya entró'],
  [L + 'ayuda.ts', 'free_quota_month, client_key, is_test', 'free_quota_month, is_test', 'una excepción que ya no hace falta'],
  [C, 'if (await yaEsDeUnaOperacion(pi)) return', 'if (false) return', 'suelta la retención de una operación ya guardada'],
  [C, 'if (x.luego === undefined && !x.pago && !x.llave) {', 'if (x.luego === "deja" && !x.pago && !x.llave) {', 'suelta la retención de una operación ya guardada'],
  [C, 'return noSeSabe(pi, x); }\n', '}\n', 'sin haber podido mirar de quién es'],
  [C, 'if (libro === "guardada") return { e: "retenida", alertada: false };', '', 'sin haber podido mirar de quién es'],
  [C, "and p.operation_id is not null and p.status in ('held', 'captured', 'partially_refunded')", "and p.operation_id is not null and p.status = 'released'", 'no mira en el libro'],
  [C, "and not exists (select 1 from refunds d where d.payment_id = p.id and ${SU_LLAVE}) limit 1`, [pi]", 'limit 1`, [pi]', 'depósito cobrado de más que ya se está devolviendo'],
];
let bien = 0;
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), malo = orig.replace(a, () => b);
  if (malo === orig) { console.log(`  ✗ el lugar a cambiar no aparece en ${f}: ${String(a).slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, malo);
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); }
  catch (e) { const Z = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = Z.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${Z.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
  finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++;
  console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)} → ${r[1].trim().slice(0, 220)}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
