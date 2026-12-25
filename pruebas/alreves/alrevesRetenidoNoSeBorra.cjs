// Prueba al revés de retenidoNoSeBorra (S-120, 24 dic; guardianes/fragmentos/retenido-no-se-borra.mjs): un defecto por regla y por barrido; el guardián tiene que fallar con SU mensaje; se
// restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/retenido-no-se-borra.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'retenidoNoSeBorra', L = 'apps/web/lib/', M = 'packages/db/migrations/1357_foto_se_queda.sql', FL = L + 'foto-libre.ts';
const ELIGE = 'elige para borrar fotos', CANDADO = 'sin los candados de quien la retiene';
const B = ['mensajes-purga', 'mandao-barrido', 'repartidor-barrido', 'ayuda-cita', 'compa/purga', 'datos/retener', 'velorio'];
const casos = [
  ...B.map((f) => [`${L}${f}.ts`, /not foto_se_queda\((?:m\.)?id\)/, 'true', ELIGE]),
  ...B.map((f) => [`${L}${f}.ts`, /conFotoLibre\(m\.id, async \(\) => \{/, 'sinCandado(m.id, async () => {', CANDADO]),
  [L + 'viaje-purga.ts', 'and foto_se_queda(mr.id)', 'and false', ELIGE],
  [L + 'viaje-purga.ts', 'for (const f of fotos) if (await fotoSeQueda(c, f.id)) return false;', '', CANDADO],
  [L + 'salud-mensajes.ts', 'x.purged_at is null and foto_se_queda(x.id)', 'x.purged_at is null and retencion_espera(x.id)', ELIGE],
  [L + 'salud-mensajes.ts', '.fotoSeQueda(c, f.id)) throw', '.fotoSeQueda(c, f.id)) console.warn', CANDADO],
  [M, " or derechos_caso_vivo('media', p_media::text)", '', 'los dos casos'],
  [M, 'cv.closed_at is not null and not derechos_retiene_cuenta(u.id)', 'cv.closed_at is not null', 'compa_purgar'],
  [FL, '  await c.query(`select retencion_candado($1::uuid)`, [id]);\n', '', 'sin tomar antes los candados'],
  [FL, 'x !== false;', 'x === true;', 'da por libre lo que no supo'],
  [FL, 'if (await fotoSeQueda(c, id)) return false;', 'await fotoSeQueda(c, id);', 'conFotoLibre borra una foto retenida'],
  [L + 'ayuda-cita.ts', 'and ${SIN_DISPUTA} and not', 'and not', 'con la disputa del banco abierta'],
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
