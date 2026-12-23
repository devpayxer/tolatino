// Prueba al revés del guardián patrocinioPrecioAceptado (Seguridad · S-48, 23 dic): se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'patrocinioPrecioAceptado', N = 'apps/web/lib/patrocinio.ts', E = 'apps/web/lib/patrocinio-evento.ts', P = 'apps/web/app/panel/Patrocinio.tsx';
let bien = 0, total = 0;
const casos = [[N, 'coalesce(s.renew_ok_cents, 0))";', 'coalesce(s.renew_ok_cents, 0), 999999)";', 'TOPE_RENOV'], [P, 'visto: { total: precio(dur) }', 'visto: null', 'manda lo que enseñó'], [P, '...(v.paga ? [', '...(true ? [', 'solo quien paga']];
for (const [f, v, a] of [[N, 'vencerUno', 'aceptarPrecioRenov'], [E, 'vencerUnoEvt', 'aceptarPrecioRenovEvento']]) casos.push(
  [f, 'mandada ? aCobrar : s.tope', 'aCobrar', `${v}: antes de cobrar`], [f, 'if (!v.vale) return await sinSuOk(aCobrar);', '', `${v}: antes de cobrar`], [f, '      await terminar(m);\n', '', `${v}: sin su OK`],
  [f, 'mandada = !!camino?.enviada', 'mandada = !!camino', `${v}: solo una renovación que de verdad`], [f, 'centavos: aCobrar,', 'centavos: 1 * aCobrar,', `${v}: se cobra lo mismo`], [f, '{ uid: x.payer, unaVez:', '{ uid: x.negocio, unaVez:', 'a quien lo paga, con su llave'],
  [f, 'if (s.payer !== quien) return SOLO_QUIEN_PAGA;', '', `${a}: solo quien lo paga`], [f, 'v = montoVisto(visto, { total: cents });', 'v = montoVisto({ total: cents }, { total: cents });', `${a}: comparado`],
  [f, 'and s.renew_avisado_cents is distinct from p.cents', '', 'una vez por precio'], [f, '/* «Terminar antes»', 'void db().query("update x set renew_ok_cents = 1");\n/* «Terminar antes»', 'lo escribe solo']);
for (const [f, a, b, dice] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8'); total++;
  if (!orig.includes(a)) { console.log(`  ✗ no encontré en ${f}: ${a.slice(0, 80)}`); continue; }
  let r = [false, 'el guardián no dijo nada'];
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { const S = String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)), l = S.find((x) => x.includes(dice)); r = [!!l, l ?? `esperaba «${dice}» y salió: ${S.join(' | ') || String(e.stderr).slice(0, 200)}`]; } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} ${path.basename(f)}: ${a.trim().slice(0, 45)} → ${r[1].trim().slice(0, 200)}`);
}
console.log(`${G} al revés: ${bien}/${total}`); process.exit(bien === total ? 0 : 1);
