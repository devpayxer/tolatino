// Prueba al revés del encargo 9w-con (parte 2, 9 dic): Panel › Envíos solo existe con «reparto.envios» encendido y «Volver a buscar» tiene tope en el servidor
// (enviosDelPanelDetrasDelInterruptor). Solo textos (sin base): cada caso siembra el defecto y el guardián lo caza ([guardián] en la salida); los controles no caen; cada
// archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa de punta a punta, en pruebas/e2e/con9w2.cjs.
// Uso: node pruebas/alreves/alrevesConEnvios2.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };
const LB = 'apps/web/lib/envios-buscar.ts', AC = 'apps/web/app/panel/acciones-envios.ts', PG = 'apps/web/app/panel/[id]/[[...r]]/page.tsx';
const G0 = 'enviosDelPanelDetrasDelInterruptor';
const casos = [
  [G0, 'enviosEncendido lee otro interruptor', LB, "flag_en_ciudad('reparto.envios', $1) as on`", "flag_en_ciudad('reparto.mandao', $1) as on`", true],
  [G0, 'el tope de «volver a buscar» se quita', LB, '  if (l.usados >= BUSCAR_DE_NUEVO_MAX) return no(', '  if (false) return no(', true],
  [G0, 'el tope lo cuenta otra cosa', LB, "and l.status = 'no_driver' and o.status", "and l.status = 'no_driver' and 1=1 and o.status", false],
  [G0, 'el tope cuenta cualquier paso', LB, "flag_en_ciudad('reparto.envios', s.city_id) as en,\n            (select count(*)::int from delivery_leg_events e join delivery_legs dl on dl.id = e.leg_id where dl.operation_id = s.operation_id and e.from_status = 'no_driver' and e.to_status = 'searching')", "flag_en_ciudad('reparto.envios', s.city_id) as en,\n            (select count(*)::int from delivery_leg_events e join delivery_legs dl on dl.id = e.leg_id where dl.operation_id = s.operation_id and e.to_status = 'searching')", true],
  [G0, 'el envío no se comprueba contra el negocio', LB, "where o.number = $1 and s.business_id = $2 and l.status = 'no_driver'", "where o.number = $1 and $2 is not null and l.status = 'no_driver'", true],
  [G0, 'volver a buscar mueve con otro papel', LB, 'moverTramo({ userId: null, papel: "system" }, l.leg, "searching"', 'moverTramo({ userId: quien.userId, papel: "admin" }, l.leg, "searching"', true],
  [G0, 'una acción del panel salta «entrar»', AC, 'export async function envCancelar(id: string, numero: string, llave?: string): Promise<Res & { texto?: { es: string; en: string } }> {\n  const a = await entrar(id); if (!a) return SIN_ACCESO;', 'export async function envCancelar(id: string, numero: string, llave?: string): Promise<Res & { texto?: { es: string; en: string } }> {\n  const a = await accesoPanel(id, "dlv"); if (!a) return SIN_ACCESO;', true],
  [G0, '«entrar» no mira el interruptor', AC, '  return a && (await enviosEncendido(a.negocio.city_id)) ? a : null;', '  return a;', true],
  [G0, 'la ruta de Envíos existe sin el interruptor', PG, '  if (ruta.sec === "env" && !envOn) notFound();', '', true],
  [G0, 'Cobros suma también los fijos', LB, "dd.kind = 'independent'", "dd.kind is not null", true],
  // Controles: no deben caer.
  [G0, 'control: un comentario más en la acción', AC, 'export async function envCancelar(', '// nota\nexport async function envCancelar(', false],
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
