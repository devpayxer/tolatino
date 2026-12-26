// Prueba al revés de anuncioOcultoCortaVisitas (S-40, 23 dic). Se mete cada defecto y el guardián debe fallar; en los marcados «e2e», además la prueba
// s40-anuncio-oculto (con la base) tiene que caer con «✗». Después se restaura y todo pasa.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ, V = 'apps/web/lib/visitas-inm.ts', G = 'anuncioOcultoCortaVisitas';
const casos = [
  ['apps/web/app/admin/acciones-negocios.ts', 'const vis = await visitasDelAnuncio(c, b.id, itemId, ocultar, soloPausar);\n    const I =', 'const vis = 0;\n    const I =', 'ocultar una propiedad no toca sus visitas'],
  ['apps/web/app/admin/acciones-negocios.ts', 'const vis = await visitasDelAnuncio(c, b.id, itemId, ocultar, soloPausar);\n    const A =', 'const vis = 0;\n    const A =', 'ocultar un carro no toca sus pruebas'],
  ['apps/web/lib/pausas.ts', '.retirarAnuncio(c, negocio, item, "equipo")', '.cerrarAnuncio(c, negocio, item)', '«Posible estafa» no toca las demás visitas', 'e2e'],
  ['apps/web/lib/vivienda-cola.ts', '.retirarAnuncio(c, negocio, itemId, "equipo")', '.cerrarAnuncio(c, negocio, itemId)', 'la vivienda no confirmada no toca sus visitas'],
  [V, 'if (o.pausa) return null;', '', 'la dirección sale en espera', 'e2e'],
  [V, "in ('confirmed', 'done') and not ${EN_PAUSA}`", "in ('confirmed', 'done')`", 'el negocio ve la casa del cliente en espera'],
  [V, "interval '2 hours' and not ${EN_PAUSA}", "interval '2 hours'", 'recordatorio en espera'],
  [V, 'if (!o?.pausa) return 0;\n      await retirarUna(c, o.id, grupoVivo(o), "equipo");', 'if (!o?.pausa) return 0;', 'en espera y sin tiempo no se cancela', 'e2e'],
  [V, 'if (o.pausa) return enPausaMsg(); // S-40', '// S-40', 'aceptar otra hora en espera', 'e2e'],
  [V, '    if (o.pausa) return enPausaMsg();\n    if (o.sinLic) return sinLicMsg(true);', '    if (o.sinLic) return sinLicMsg(true);', 'el negocio confirma en espera', 'e2e'],
  [V, '    await candadoAnuncio(c, o0.biz, o0.det.item_id);\n    const o = await leer(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);\n    if (!o || !["change_proposed", "confirmed"]', '    const o = await leer(c, "o.user_id = $1 and o.number = $2", [userId, numero], true);\n    if (!o || !["change_proposed", "confirmed"]', 'aceptar sin esperar el candado'], // «Cambiar la hora» toma el mismo candado: la vigila visitasLoQueVio
  [V, 'async function candadoAnuncio(c: PoolClient, negocio: string, itemId: unknown) {\n  await candadoNegocio(c, negocio);', 'async function candadoAnuncio(c: PoolClient, negocio: string, itemId: unknown) {', 'el artículo antes que el negocio', 'e2e'],
  ['apps/web/lib/autos.ts', '  await cerrarAnuncio(c, negocio, itemId); // S-40', '  // S-40', 'vender un carro sin esperar a quien pide la prueba'],
  ['apps/web/app/admin/acciones-negocios.ts', 'await visitasDelAnuncio(c, b.id, itemId, ocultar, false);', '', 'ocultar un servicio no toca sus visitas'],
  ['apps/web/lib/escrito-a-mano.ts', 'if (!suyo) await visitasDelAnuncio(c, negocio, f.id, true, true);', '', 'lo escrito a mano se oculta y sus visitas siguen'],
  [V, "or o.status <> 'confirmed' or o.scheduled_at > now())", "or ((o.status <> 'confirmed' or o.scheduled_at > now()) and not exists (select 1 from help_requests h where h.operation_id = o.id)))", 'S-112 (1)', 'e2e'],
  [V, "and o.scheduled_at < now() + interval '2 hours' order by o.id", "and o.scheduled_at < now() + interval '2 hours' and not exists (select 1 from help_requests h where h.operation_id = o.id) order by o.id", 'S-112 (2)', 'e2e'],
  [V, 'x.caso ? "vis_vendido_caso" : "vis_vendido"', '"vis_vendido"', 'S-112 (3)', 'e2e'],
  [V, 'await candadoAnuncio(c, negocio, f.item);', '', 'pedir sin esperar el candado'],
];
const guardian = () => { const r = spawnSync('node', ['guardianes/run.mjs', '--solo', G], { cwd: R, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return `${r.stdout || ''}${r.stderr || ''}`; };
const prueba = () => { const r = spawnSync('node', ['pruebas/e2e/s40-anuncio-oculto.cjs'], { cwd: R, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return { st: r.status, txt: `${r.stdout || ''}${r.stderr || ''}` }; };
let bien = 0;
for (const [f, a, b, que, e2e] of casos) {
  const ruta = path.join(R, f), orig = fs.readFileSync(ruta, 'utf8');
  if (orig.split(a).length !== 2) { console.log(`  ✗ el texto a cambiar no está una sola vez en ${f}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let g, p = null;
  try { g = guardian(); if (e2e) p = prueba(); } finally { fs.writeFileSync(ruta, orig); }
  const okG = g.includes(`[${G}]`), okP = !p || (p.st !== 0 && /✗ /.test(p.txt));
  console.log(`  ${okG && okP ? '✓' : '✗'} al revés (${que}): guardián ${okG ? 'falla' : 'NO falló'}${p ? ` · prueba ${okP ? 'falla' : 'NO falló'}` : ''}`);
  if (okG && okP) bien++;
}
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true }), p = prueba();
console.log(`\n${bien}/${casos.length} defectos cazados · con el código restaurado: guardián ${limpio ? 'limpio' : 'ROJO'}, prueba ${p.st === 0 ? 'pasa' : 'ROJA'}`);
process.exit(bien === casos.length && limpio && p.st === 0 ? 0 : 1);
