// Prueba al revés de aDomicilioSinCalle (24 dic, S-118): un defecto por regla; el guardián tiene que fallar con SU mensaje; se restaura. Solo textos.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'aDomicilioSinCalle', M = 'packages/db/migrations/0628_a_domicilio_sin_calle.sql', P = 'apps/web/app/panel/acciones-direccion.ts', A = 'apps/web/app/admin/acciones-negocios.ts';
const casos = [
  [M, '    new.address := null;\n', '', 'no quita la calle'],
  [M, '    new.address_ref := null;\n', '', 'no quita la calle'],
  [M, "if new.operation = 'casa' then", "if new.operation = 'casa' and new.category_id = 'NEG-BELL' then", 'no quita la calle'],
  [M, 'else new.works_from_home := true;', 'else null;', 'saldría exacto'],
  [M, 'new.geo := negocio_geo_publico(new.geo, true);', 'null;', 'saldría exacto'],
  [M, 'before insert or update on businesses', 'before insert on businesses', 'no corre en cada escritura'],
  ['packages/db/migrations/0629_defecto.sql', null, 'drop trigger if exists businesses_a_domicilio_sin_calle on businesses;\n', 'apaga el disparador'],
  [P, "works_from_home or operation = 'casa') as casa", 'works_from_home) as casa', 'en alguna categoría'],
  [A, "works_from_home or operation = 'casa' as casa", 'works_from_home as casa', 'dice que guardó la calle'],
  [P, 'if (local && acc.kind !== "owner")', 'if (local && !acc)', 'sin que la confirme el dueño'],
  [P, "and works_from_home and admin_edits->'cocina' ? 'espera'", 'and works_from_home', 'sin que la confirme el dueño'],
  [A, "? await c.query(`update businesses set works_from_home = true,", '? await c.query(`update businesses set works_from_home = $2::boolean,', 'la muestra solo su dueño'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), nuevo = a === null;
  if (nuevo && fs.existsSync(ruta)) { console.log(`  ✗ ${f} ya existe`); continue; }
  const orig = nuevo ? '' : fs.readFileSync(ruta, 'utf8');
  if (!nuevo && orig.split(a).length !== 2) { console.log(`  ✗ el lugar a cambiar no aparece una vez en ${f}: ${a.slice(0, 60)}`); continue; }
  let l = []; fs.writeFileSync(ruta, nuevo ? b : orig.replace(a, () => b));
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { if (nuevo) fs.unlinkSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0]?.trim().slice(0, 200) ?? 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
