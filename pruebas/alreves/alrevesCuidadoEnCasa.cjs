// Prueba al revés de cuidadoEnCasa (23 dic, Niños y Deporte; guardianes/fragmentos/cuidado-en-casa.mjs): un defecto por regla; el guardián tiene que fallar con SU
// mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/ninos-puerta.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'cuidadoEnCasa', DM = 'packages/db/migrations/', M = DM + '1200_cuidado_en_casa_zona.sql', N = DM + '1299_alreves_casa.sql';
const casos = [
  [M, "when f.k in ('casa', 'ninera') then true", "when f.k in ('casa') then true", 'no mira el tipo del negocio'],
  [M, "tipo_negocio(cat, subs) in ('casa', 'ninera')", "tipo_negocio(cat, subs) in ('ninera')", 'no mira el tipo del negocio'],
  [M, "'NEG-NINOS-02', ", '', 'entre otras subcategorías'],
  [M, 'new.works_from_home := true;', 'null;', 'no enciende works_from_home'],
  [M, 'create trigger businesses_casa_ninos before insert or update on', 'create trigger businesses_casa_ninos before insert on', 'falta el disparador: businesses_casa_ninos'],
  [M, 'after insert or update of kind_override on', 'after insert on', 'falta el disparador: insc_settings_casa_ninos'],
  [M, 'after update of business_type, business_type_rank, status on', 'after update of status on', 'falta el disparador: subcategories_casa_ninos'],
  [M, "\n where b.category_id = 'NEG-NINOS' and not b.works_from_home and ninos_en_casa(b.id, b.category_id, b.subcategory_ids);\nselect", '\n where false;\nselect', 'los negocios que ya existían'],
  [N, null, 'begin;\ndrop trigger businesses_casa_ninos on businesses;\ncommit;\n', 'quita un disparador'],
  [N, null, 'begin;\nalter table businesses disable trigger businesses_casa_ninos; alter table businesses enable trigger businesses_casa_ninos;\ncommit;\n', 'apaga un disparador'],
];
let bien = 0;
for (const [f, a, b, msg] of casos) {
  const ruta = path.join(R, f), orig = a === null ? null : fs.readFileSync(ruta, 'utf8');
  if (a !== null && orig.split(a).length !== 2) { console.log(`  ✗ el lugar a cambiar no aparece una vez en ${f}: ${a.slice(0, 60)}`); continue; }
  fs.writeFileSync(ruta, a === null ? b : orig.replace(a, () => b));
  let l = [];
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { if (a === null) fs.rmSync(ruta); else fs.writeFileSync(ruta, orig); }
  const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
  console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R);
console.log(`${bien}/${casos.length} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
process.exit(bien === casos.length && limpio ? 0 : 1);
