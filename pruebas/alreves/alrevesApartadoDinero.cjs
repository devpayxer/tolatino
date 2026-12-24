// Prueba al revés del guardián apartadoDineroClaro (23 dic, TIE-0: «Devolver» en apartados, el detalle del plan y el tope del carrito).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([apartadoDineroClaro]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'apartadoDineroClaro';
const TX = 'apps/web/app/admin/acciones-tx.ts', UI = 'apps/web/app/admin/Transacciones.tsx', PA = 'apps/web/app/panel/Apartados.tsx', T = 'apps/web/app/(app)/n/[id]/Tienda.tsx', AP = 'apps/web/lib/apartados.ts';
// [archivo, texto, defecto, lo que dice el guardián]
const casos = [
  // (a) El número.
  [TX, '/^([ACFVNIRT]-', '/^([CFVNIRT]-', 'no admite el número de «hold»'],
  [TX, '/^([ACFVNIRT]-', '/^([ACFVNIR]-', 'no admite el número de «rental»'],
  [UI, 'const DEVUELVE = new Set(["order",', 'const DEVUELVE = new Set(["visit", "order",', 'no sabe con qué empieza su número'],
  // (b) El plan de pagos.
  [TX, 'if (o.kind === "hold" && (await db().query(`select 1 from layaway_plans', 'if (o.kind === "order" && (await db().query(`select 1 from layaway_plans', 'no se devuelve por monto'],
  [UI, '!x.suyoNeg && !x.apt?.plan &&', '!x.suyoNeg &&', 'no ofrece «Devolver» en un plan'],
  [TX, 'and cobro_en_disputa(p.id)`', 'and false`', 'con una disputa del banco'],
  [PA, 'else if (sinPagar) out.push', 'else if (false) out.push', 'un encargo devuelto entero'],
  // (c) El panel y el carrito.
  [PA, ': x.plan ? E2("Recogido · el plan ya estaba pagado completo."', ': x.nota ? E2("Recogido · el plan ya estaba pagado completo."', 'el detalle de un plan'],
  [PA, ': x.plan ? [{ k: E2("CLIENTE"', ': x.lat ? [{ k: E2("CLIENTE"', 'el detalle de un plan'],
  [PA, ': x.plan ? E2("· plan de pagos", "· layaway")', '', 'el detalle de un plan'],
  [T, 'const MAX_LINEAS_CARRITO = 10;', 'const MAX_LINEAS_CARRITO = 12;', 'el tope del servidor'],
  [AP, 'export const MAX_LINEAS = 10', 'export const MAX_LINEAS = 8', 'el tope del servidor'],
  [T, 'a.k !== "plan"), n];', 'a.k !== "plan"), n].slice(-10);', 'nunca borra uno callado'],
];
let bien = 0, total = 0;
const correr = (dice) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, 'el guardián no dijo nada']; }
  catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); return [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que}) → ${out.trim().slice(0, falla ? 170 : 400)}`); if (falla) bien++; };
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${G}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${G}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(dice); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
