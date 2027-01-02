// Prueba al revés del guardián cobroUnNo (2 ene): con un «no» del banco sin aplicar, el reloj no anota otro intento.
// Se inyecta el defecto, el guardián debe fallar con SU mensaje; se restaura.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cobroUnNo', L = 'apps/web/lib/', S = `${L}semana-cobro.ts`, K = `${L}catering-cobro.ts`, P = `${L}planes.ts`, F = `${L}cobro-fuera.ts`;
const casos = [
  [S, '    if (quien === "corte" && (await noSinAplicar(c, caja))) return null;\n', '', 'se anota otro intento'],
  [S, 'if (quien === "corte" && (await noSinAplicar(c, caja)))', 'if (await noSinAplicar(c, caja))', 'se anota otro intento'],
  [S, 'const x = await noSinAplicar(c, caja);', 'const x = await otraCosa(c, caja);', 'otra condición'],
  [S, 'order by i.id desc limit 1) i on true', 'and i.last_error = \'card_declined\' limit 1) i on true', 'esperaría para siempre'],
  [S, '  if (quien === "corte") await aplicarFallo(caja);\n', '', 'muere a la mitad'],
  [K, "(i.status = 'pending' or ${NO_SIN_APLICAR}) limit 1`", "i.status = 'pending' limit 1`", 'se anota otro intento'],
  [K, "coalesce(i.last_error, '') not in ('sin_mandar', 'nunca_llego', 'devuelto') and (i.detail", '(i.detail', 'cambió lo que cuenta'],
  [K, '(await qAcceso<{ id: string; num: string }>(SIS, `select i.id', '(await db().query<{ id: string; num: string }>(`select i.id', 'quedó a medias'],
  [P, '    if (await CF.sinTerminar(c, "plan", subId)) return null;\n', '', 'cobrarPeriodo: se anota'],
  [P, 'and status = $2 and next_charge_on = $3::date and (retry_on is null or retry_on <= $4::date)', 'and status = $2 and next_charge_on = $3::date', 'cobrarMes: se anota'],
  [P, 'and next_charge_on = $2::date and (retry_on is null or retry_on <= $3::date)', 'and next_charge_on = $2::date', 'cobrarPeriodo: se anota'],
  [F, "(status = 'pending' or fail_step = 'owed') limit 1", "status = 'pending' limit 1", 'una sola consulta'],
  [`${L}apartados.ts`, null, '\nexport const _x = (CF: any) => CF.anotarCobro({});\n', 'un cobro nuevo'],
];
let bien = 0;
const correr = (m) => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; } catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`) && x.includes(m)) ?? ''; return [!!l, l]; } };
for (const [f, a, b, m] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (a !== null && !orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, a === null ? orig + b : orig.replaceAll(a, () => b));
  let r; try { r = correr(m); } finally { fs.writeFileSync(ruta, orig); }
  if (r[0]) bien++; console.log(`  ${r[0] ? '✓' : '✗'} al revés (${f.split('/').pop()}: ${(a ?? 'un cobro nuevo').trim().slice(0, 50)})${r[1] ? ' → ' + r[1].trim().slice(0, 170) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== casos.length || !limpio) process.exit(1);
