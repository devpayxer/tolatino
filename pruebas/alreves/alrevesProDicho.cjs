// Prueba al revés de proDicho (24 dic, Profesionales · PR-2a C; guardianes/fragmentos/pro-dicho.mjs): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura y al final
// todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/pro-dicho.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'proDicho', C = 'apps/web/lib/salud-pro-comun.ts', S = 'apps/web/lib/salud-pro.ts', F = 'apps/web/app/(app)/n/[id]/Pro.tsx', A = 'apps/web/app/panel/acciones-salud-pro.ts', P = 'apps/web/app/panel/SaludPro.tsx', D = 'apps/web/lib/onb/datos.ts';
// [archivo, texto (una vez), defecto, mensaje que tiene que salir]
const casos = [
  [C, 'warr: D.has("warr") ? h.warr : null', 'warr: h.warr', 'dichoPro enseña «warr» solo si'],
  [C, 'plan: D.has("plan") && h.plan', 'plan: h.plan', 'dichoPro enseña «plan» solo si'],
  [F, 'dicho.days == null ? "—" : dl(dicho.days)', 'dl(h.days)', 'nunca el valor de fábrica'],
  [C, 'x.est ? E2("presupuesto antes"', 'h.est ? E2("presupuesto antes"', 'el resumen del panel y del Super Admin'],
  [S, 'if (x.plan) F.add("plan");', 'if (h.plan) F.add("plan");', 'los filtros «plan» y «urgente»'],
  [A, 'dice.push(k); put(col', 'put(col', 'guardar un campo lo da por dicho'],
  [P, 'n === NADA ? (d < 0 ? NADA : S.warr)', 'n === NADA ? S.warr', 'con «Sin decir», el − de «warr»'],
  [P, 'tgOn: x.plan', 'tgOn: S.plan', 'el panel enseña encendido solo'],
  [F, 'E2("Nada se cobra sin tu OK.", "Nothing is charged without your OK.")]);', 'E2("Te mandan la prueba.", "They send you a proof.")]);', 'no promete lo que la app todavía no hace'],
  [D, "'First consultation free'], def: false", "'First consultation free'], def: true", 'el alta no contesta «free1»'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'), n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`  ✗ el lugar a cambiar aparece ${n} veces en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
