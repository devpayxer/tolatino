// Prueba al revés del encargo 9w-con (parte 1, 9 dic): el alta del independiente conectada a /repartidor solo existe con «reparto.independientes» encendido, y lo decide la
// base (altaDetrasDelInterruptor). Solo textos (sin base): cada caso siembra el defecto y el guardián lo caza ([guardián] en la salida); los controles no caen; cada
// archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa de punta a punta, en pruebas/e2e/con9w1.cjs.
// Uso: node pruebas/alreves/alrevesConAlta1.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
const PA = 'apps/web/lib/repartidor-papeles.ts', AC = 'apps/web/app/repartidor/acciones.ts', PG = 'apps/web/app/repartidor/page.tsx', RV = 'apps/web/app/repartidor/Repartidor.tsx';
const G0 = 'altaDetrasDelInterruptor';
const casos = [
  [G0, 'empezarAlta crea el perfil sin mirar el interruptor', PA, '  if (!(await altaEncendida(ciudadId))) return no("Esto todavía no está disponible en tu ciudad.", "This is not available in your city yet.");\n', '', true],
  [G0, 'altaEncendida lee otro interruptor', PA, "flag_en_ciudad('reparto.independientes', $1) as on`, [ciudadId]", "flag_en_ciudad('reparto.envios', $1) as on`, [ciudadId]", true],
  [G0, 'la acción del vehículo escribe SQL ella misma', AC, '  const r = await empezarAlta(u.id, loc.c.id,', '  await (await import("@/lib/db")).db().query("select 1");\n  const r = await empezarAlta(u.id, loc.c.id,', true],
  [G0, 'la ciudad la manda el teléfono', AC, 'empezarAlta(u.id, loc.c.id,', 'empezarAlta(u.id, String((v as { ciudad?: string })?.ciudad ?? loc.c.id),', true],
  [G0, 'la verificación se pide antes del consentimiento', AC, '  const c = await consentirAntecedentes(u.id, String(version ?? ""));\n  if (!c.ok) return c;\n  const r = await pedirAntecedentes(u.id, c.consentimiento);', '  const r = await pedirAntecedentes(u.id, "1");\n  const c = await consentirAntecedentes(u.id, String(version ?? ""));\n  if (!c.ok) return c;', true],
  [G0, 'la página enciende el alta siempre', PG, 'const altaOn = await altaEncendida((await ubicacion(u)).c.id);', 'const altaOn = true;', true],
  [G0, 'la pantalla pinta el alta aunque esté apagado', RV, '    if (!altaOn) return null;\n    const volver = () => setPa(null);', '    const volver = () => setPa(null);', true],
  [G0, 'cambiar de vehículo no invalida seguro ni registro', PA, "set status = 'replaced'", "set status = 'replaced' where false and true --", true],
  // Controles: no deben caer.
  [G0, 'control: un comentario más en la acción', AC, 'export async function repAltaVehiculo(', '// nota\nexport async function repAltaVehiculo(', false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
console.log('\nCada guardián caza su defecto');
for (const [G, forma, f, a, b, debeCaer] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
  ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
