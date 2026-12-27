// Al revés del guardián grupoSigueAbierto (23 dic): cada caso rompe una parte de «un grupo por mes o por semana sigue abierto»; el guardián debe fallar con SU renglón; se restaura.
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..', '..'), G = 'grupoSigueAbierto';
const M = 'packages/db/migrations/0961_grupos_que_siguen_abiertos.sql', E = 'apps/web/lib/edu.ts';
const casos = [
  [M, "coalesce(k in ('mes', 'semana'), false)", "coalesce(k in ('mes'), false)"], // la semana deja de seguir
  [M, "if k = 'semana' and tipo = 'camp' then new.ends_on := new.starts_on + 6; k := null; end if;", ''], // el campamento se queda abierto
  [M, "  if new.ongoing and new.status = 'started' then new.status := 'open'; end if;\n", ''], // el barrido lo vuelve a cerrar
  [M, 'before insert or update of status, ends_on,', 'before insert or update of ends_on,'], // no mira el cambio de estado
  [M, "check (not (ongoing and (ends_on is not null or status = 'started')))", 'check (true)'], // sin la regla
  [E, 'it.k === "semana" && p.una === true ?', 'it.k === "semana" || it.k === "mes" ?'], // el mes nace con fecha de fin
  [E, "update class_groups set seats_total = $2, updated_at = now() where id = $1", "update class_groups set seats_total = $2, ongoing = false, updated_at = now() where id = $1"], // lo escribe el código
];
const crear = [
  ['packages/db/migrations/9998_zz_grupo.sql', '-- compatible: prueba\nbegin;\ndrop trigger if exists class_groups_sigue on class_groups;\ncommit;\n'],
  ['packages/db/migrations/9999_zz_grupo.sql', '-- compatible: prueba\nbegin;\nalter table class_groups drop constraint if exists class_groups_sigue_check;\ncommit;\n'],
];
let bien = 0, total = 0;
const correr = () => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
const informe = (que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${G} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [f, a, b] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  informe(`${f.split('/').pop()}: ${a.slice(0, 40).replace(/\n/g, ' ')}`, r);
}
for (const [f, t] of crear) {
  const ruta = path.join(R, f);
  fs.writeFileSync(ruta, t);
  let r; try { r = correr(); } finally { fs.unlinkSync(ruta); }
  informe(`crear ${f.split('/').pop()}`, r);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === total && limpio ? 0 : 1);
