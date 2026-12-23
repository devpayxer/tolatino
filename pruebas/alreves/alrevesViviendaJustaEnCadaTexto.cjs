// Prueba al revés del guardián viviendaJustaEnCadaTexto (23 dic, Br-2: cada puerta de texto, cada fuente del repaso y la decisión sobre lo leído).
// Se inyecta el defecto, el guardián debe fallar con SU mensaje ([viviendaJustaEnCadaTexto]); se restaura.
const ENT = require('../lib/entorno.cjs'); // rutas del repo, salida y secretos de la corrida (nunca en el repo)
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const M45 = 'packages/db/migrations/1045_vivienda_opciones_y_avisos.sql', R = ENT.RAIZ, G = 'viviendaJustaEnCadaTexto', T = 'apps/web/lib/vivienda-textos.ts', M = 'packages/db/migrations/1041_vivienda_justa_en_cada_texto.sql';
const casos = [
  [G, 'apps/web/lib/novedades.ts', '.frenoVivienda(', '.nada('],
  [G, 'apps/web/lib/cupones.ts', '.frenoVivienda(', '.nada('],
  [G, 'apps/web/lib/resenas.ts', '.frenoVivienda(', '.nada('],
  [G, 'apps/web/app/panel/acciones.ts', 'if (vj) return no(vj.es, vj.en);', ''],
  [G, 'apps/web/app/panel/acciones-servicios.ts', 'if (alto) return no(alto.es, alto.en);', ''],
  [G, 'apps/web/lib/compa/respuesta-auto.ts', '.frenoVivienda(', '.nada('],
  [G, 'apps/web/lib/comunidad.ts', '.frenoViviendaCom(p.body)', '.nada(p.body)'],
  [G, 'apps/web/lib/barrido.ts', '["viviendaTextos",', '["otraCosa",'],
  [G, T, '\n  coupon: `select', '\n  cupon: `select'],
  [G, T, ' || huella(t) !== vista', ''],
  [G, T, 'await c.query(`update fair_housing_texts t set checked_at', 'await c.query(`update items set status = \'hidden\' where false`); await c.query(`update fair_housing_texts t set checked_at'],
  [G, 'apps/web/app/(app)/publica/acciones.ts', 'await frenoViviendaDe(', 'await nada('],
  [G, 'apps/web/app/admin/acciones-negocios.ts', '.frenoViviendaDe(', '.nada('],
  [G, M45, 'descr, svc_opts, status', 'descr, status'],
  [G, M45, 'poll, aviso, status', 'status'],
  [G, M, "coupons_vivienda after insert", "coupons_otro after insert"],
  [G, M, "fair_housing_phrases_repasar after insert", "otro_repasar after insert"],
];
let bien = 0, total = 0;
const correr = (g) => {
  try { execSync(`node guardianes/run.mjs --solo ${g}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${g}]`)) ?? ''; return [!!l, l]; }
};
const informe = (g, que, [falla, out]) => { total++; console.log(`  ${falla ? '✓' : '✗'} ${g} al revés (${que})${out ? ' → ' + out.trim().slice(0, 170) : ''}`); if (falla) bien++; };
for (const [g, f, a, b] of casos) {
  const ruta = path.join(R, f);
  if (!fs.existsSync(ruta)) { total++; console.log(`  ✗ ${g}: no existe ${f}`); continue; }
  const orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${g}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(g); } finally { fs.writeFileSync(ruta, orig); }
  informe(g, `${f.split('/').pop()}: ${a.trim().slice(0, 50)}`, r);
}
let limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} defectos cazados · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
