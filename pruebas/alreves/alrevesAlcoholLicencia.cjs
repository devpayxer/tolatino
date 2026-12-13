// Prueba al revés de alcoholSoloConLicencia, parte LICENCIA (9al-1 · plan alcohol.md §9.2; BQ): la licencia de licor vende solo si es del negocio, está
// verificada en licenses ('valid') y por el equipo contra el registro del PLCB (al.verified_at), y no venció EN LA FECHA DE SU CIUDAD; nunca por un
// derivado. Cada caso mete el defecto en la última definición de alcohol_licencia_vigente (0438) y el guardián tiene que fallar con SU mensaje; después
// se restaura y el guardián vuelve a quedar limpio (verde al deshacer). De punta a punta: pruebas/e2e/alc9al1licencia.cjs.
// Corre el guardián integrado (node guardianes/run.mjs --solo alcoholSoloConLicencia) si ya está en run.mjs; si no, el fragmento
// (guardianes/fragmentos/alcohol-licencia.mjs), que imprime con el mismo formato.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ, G = 'alcoholSoloConLicencia';
const MIG = archivoUltimaFn('alcohol_licencia_vigente');
const integrado = new RegExp(`\\n  ${G}\\(\\) \\{`).test(fs.readFileSync(path.join(R, 'guardianes/run.mjs'), 'utf8'));
const ORDEN = integrado ? `node guardianes/run.mjs --solo ${G}` : 'node guardianes/fragmentos/alcohol-licencia.mjs';
let bien = 0, total = 0;
const caso = (ok, que, extra = '') => { total++; if (ok) bien++; console.log(`  ${ok ? '✓' : '✗'} ${que}${extra ? ' → ' + extra : ''}`); };
// [archivo, texto que se cambia (aparece UNA vez), por qué, mensaje que tiene que salir]
const casos = [
  [MIG, '     and al.expires_on >= fecha_en_ciudad(al.city_id, p_at)\n', '', 'quitar expires_on >=', 'el vencimiento se compara con la fecha de la ciudad en cada consulta'],
  [MIG, "     and l.status = 'valid'\n", "     and l.status in ('valid', 'review')\n", "aceptar status = 'review'", "solo status = 'valid'"],
  [MIG, '   where l.business_id = p_business\n', '   where l.business_id = p_business and exists (select 1 from business_stats_cache s where s.business_id = p_business and s.alcohol_ok)\n', 'leer el derivado', 'no lee un derivado'],
  [MIG, '     and l.member_id is null\n', '', 'aceptar licencia de una persona del equipo', 'solo la licencia del NEGOCIO (member_id is null)'],
  [MIG, '     and al.verified_at is not null\n', '', 'quitar verified_at', 'solo la verificada por el equipo contra el registro del PLCB'],
];
const correr = () => {
  try { execSync(ORDEN, { cwd: R, stdio: 'pipe' }); return []; }
  catch (e) { return String(e.stderr).split('\n').filter((x) => x.trim().startsWith(`[${G}]`)); }
};
console.log(`al revés de ${G} (licencia) con: ${ORDEN}`);
const limpio0 = correr();
if (limpio0.length) { console.log(`  ✗ el guardián ya falla ANTES de meter defectos: ${limpio0[0].trim().slice(0, 200)}`); process.exit(1); }
for (const [f, a, b, que, msg] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  const veces = orig.split(a).length - 1;
  if (veces !== 1) { total++; console.log(`  ✗ «${que}»: el texto a cambiar aparece ${veces} veces en ${f} (tiene que ser una): ${a.trim().slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let lineas; try { lineas = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const l = lineas.find((x) => x.includes(msg));
  const otros = lineas.filter((x) => !x.includes(msg));
  // Rojo por SU motivo (y solo por ese) y verde al deshacer.
  const despues = correr();
  caso(!!l && !otros.length && !despues.length, `${G} al revés (${path.basename(f)}: «${que}»)`,
    !l ? (lineas.length ? 'otro mensaje: ' + lineas[0].trim().slice(0, 160) : 'el guardián no falló')
      : otros.length ? 'además falló por otro motivo: ' + otros[0].trim().slice(0, 160)
        : despues.length ? 'al deshacer sigue rojo: ' + despues[0].trim().slice(0, 160) : l.trim().slice(0, 200));
}
let limpio = true;
if (!require('../lib/alreves-fin.cjs')(R, { mostrar: true })) limpio = false;
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
