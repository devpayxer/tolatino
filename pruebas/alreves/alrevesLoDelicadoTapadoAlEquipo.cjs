// Prueba al revés de loDelicadoTapadoAlEquipo (24 dic, Seguridad · S-99; guardianes/fragmentos/lo-delicado-tapado-al-equipo.mjs): un defecto por regla; el guardián tiene que
// fallar con SU mensaje; se restaura y al final todo queda limpio. Solo textos (sin base). Lo que pasa de verdad: pruebas/e2e/s99-delicado.cjs.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ, G = 'loDelicadoTapadoAlEquipo';
(async () => {
  const { REGLAS } = await import(path.join(R, 'guardianes/fragmentos/lo-delicado-tapado-al-equipo.mjs'));
  let bien = 0;
  for (const [f, t, msg] of REGLAS) {
    const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(t)) { console.log(`  ✗ ${msg} → el texto ya no está`); continue; }
    fs.writeFileSync(ruta, orig.replace(t, () => 'zzdefecto'));
    let l = [];
    try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); } catch (e) { l = String(e.stderr).split('\n').filter((x) => x.includes(`[${G}]`)); } finally { fs.writeFileSync(ruta, orig); }
    const suya = l.some((x) => x.includes(msg)); if (suya) bien++;
    console.log(`  ${suya ? '✓' : '✗'} ${msg}${suya ? '' : ` → ${l[0] ? 'otro mensaje: ' + l[0].trim().slice(0, 200) : 'el guardián no falló'}`}`);
  }
  // El recorrido: un archivo nuevo que lee para el equipo sin pasar por la regla, y uno de los que pasan que deja de hacerlo.
  const nuevo = path.join(R, 'apps/web/lib/zz-lector.ts'), viejo = path.join(R, 'apps/web/lib/admin-negocios.ts'), v0 = fs.readFileSync(viejo, 'utf8'), MSG = 'sin pasar por lib/delicado-equipo';
  const corre = () => { try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return ''; } catch (e) { return String(e.stderr); } };
  try {
    fs.writeFileSync(nuevo, 'import type { Staff } from "./admin";\nexport const zz = (s: Staff) => `select u.first_name from operations o join users u on u.id = o.user_id where ${s.id}`;\n');
    const x = corre(); if (x.includes(MSG) && x.includes('zz-lector.ts')) bien++; else console.log('  ✗ un lector nuevo sin la regla → el guardián no falló');
  } finally { fs.rmSync(nuevo, { force: true }); }
  try { fs.writeFileSync(viejo, v0.replace(/from "\.\/delicado-equipo"/, 'from "./operacion-delicada"')); const x = corre(); if (x.includes(MSG) && x.includes('admin-negocios.ts')) bien++; else console.log('  ✗ un lector que deja la regla → el guardián no falló'); } finally { fs.writeFileSync(viejo, v0); }
  const TOTAL = REGLAS.length + 2;
  const limpio = require('../lib/alreves-fin.cjs')(R);
  console.log(`${bien}/${TOTAL} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
  process.exit(bien === TOTAL && limpio ? 0 : 1);
})();
