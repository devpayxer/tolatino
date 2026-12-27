// Prueba al revés del guardián permisosDeBienesRaices (23 dic, Br-2: agente, hipoteca, avalúo y título piden su licencia; lo del abogado espera; nada se carga antes).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([permisosDeBienesRaices]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'permisosDeBienesRaices', D = 'packages/db/migrations/', M = D + '1048_permisos_de_bienes_raices.sql', A = D + '0570_control_de_subcategoria.sql';
const I = 'apps/web/lib/inmuebles.ts';
const Z = D + '9999_prueba_al_reves.sql'; // una migración posterior, que solo existe durante su caso
const casos = [
  [G, M, "  ('NEG-INMUEBLE-02', 'permiso', 'corredor_inmuebles', null),\n", ''],
  [G, M, "('NEG-INMUEBLE-23', 'permiso', 'prestamista_hipotecario', null)", "('NEG-INMUEBLE-23', 'permiso', 'corredor_inmuebles', null)"],
  [G, M, "('NEG-INMUEBLE-33', 'abogado', null,", "('NEG-INMUEBLE-33x', 'abogado', null,"],
  [G, A, 'begin;', "begin;\ninsert into service_templates (subcategory_id) values ('NEG-INMUEBLE-01');"],
  [G, Z, null, "delete from subcategory_controls where subcategory_id = 'NEG-INMUEBLE-01';"],
  [G, Z, null, "insert into license_rules (license_class, scope, kind) values ('corredor_inmuebles', 'US', 'pa_corredor');"],
  [G, Z, null, "insert into subcategory_controls (subcategory_id, control) values ('NEG-INMUEBLE-30', 'permiso') on conflict (subcategory_id) do update set control = excluded.control;"],
  [G, I, 'if (visible(estado)) { const f = await faltaLicencia', 'if (false) { const f = await faltaLicencia'],
  [G, I, '(await faltaLicencia(c, negocio)) ?? (await topeFree(c, negocio, itemId))', 'await topeFree(c, negocio, itemId)'],
  [G, I, 'and not permiso_vigente(b.id, k.license_need)', 'and false'],
  [G, Z, null, "update subcategory_controls set control = 'permiso' where control = 'abogado';"],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f), nuevo = a === null;
  if (!nuevo && !fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = nuevo ? null : fs.readFileSync(ruta, 'utf8');
  if (!nuevo && !orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, nuevo ? b : orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { if (nuevo) fs.unlinkSync(ruta); else fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${(a ?? b).trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
