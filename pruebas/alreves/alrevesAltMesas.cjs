// Prueba al revés de 9t · «La mesa de restaurante que vence sin respuesta, nadie se entera» (28 nov). Cada caso rompe a propósito UNO de los avisos de reservas › vencerMesas
// (el del cliente, el del restaurante, el de «otra hora», la sola vez, el SMS del cliente) o la regla de qué solicitud vence, y altfin-mesas tiene que fallar; después se restaura
// el archivo y pasa. Si una prueba salía en verde con el aviso roto, no estaba mirando nada. Necesita la base de pruebas arriba (pruebas/servir/base.sh); no necesita el servidor.
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const R = ENT.RAIZ;
const F = 'apps/web/lib/reservas.ts';
// [texto, texto roto, lo que se rompió]
const casos = [
  ['avisar(o.uid, porAlt ? "rsv_alt_fin" : "rsv_exp"', 'Promise.resolve(o.uid, porAlt ? "rsv_alt_fin" : "rsv_exp"', 'el cliente no se entera'],
  ['avisarNegocio(o.biz, porAlt ? "biz_rsv_alt_fin" : "biz_rsv_exp"', 'Promise.resolve(o.biz, porAlt ? "biz_rsv_alt_fin" : "biz_rsv_exp"', 'el restaurante no se entera'],
  ['avisar(o.uid, porAlt ? "rsv_alt_fin" : "rsv_exp"', 'avisar(o.uid, "rsv_exp"', 'a quien no contestó la otra hora le dicen que el restaurante no contestó'],
  ['avisarNegocio(o.biz, porAlt ? "biz_rsv_alt_fin" : "biz_rsv_exp"', 'avisarNegocio(o.biz, "biz_rsv_exp"', 'al restaurante le dicen que no contestó cuando fue el cliente'],
  ['if (!hay.rowCount) return;', 'if (!hay.rowCount) { if (f.numero) await avisarMesaVencida(f.numero, false); return; }', 'cada pasada vuelve a avisar'],
  ['sinSms: !o.sms', 'sinSms: false', 'el SMS del cliente que lo apagó'],
  ['(status = \'pending\' and respond_by <= now())', '(status = \'pending\' and respond_by <= now() + interval \'1 day\')', 'vence la que todavía está a tiempo'],
];
const correr = () => { const r = spawnSync('node', ['pruebas/e2e/altfin-mesas.cjs'], { cwd: R, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return { st: r.status, txt: `${r.stdout || ''}\n${r.stderr || ''}` }; };
let bien = 0;
for (const [a, b, que] of casos) {
  const ruta = path.join(R, F), orig = fs.readFileSync(ruta, 'utf8');
  if (!orig.includes(a)) { console.log(`  ✗ no encontré el texto a cambiar en ${F}: ${a.slice(0, 70)}`); continue; }
  fs.writeFileSync(ruta, orig.replace(a, () => b));
  let r;
  try { r = correr(); } finally { fs.writeFileSync(ruta, orig); }
  const cazo = r.st !== 0 && /✗ /.test(r.txt);
  console.log(`  ${cazo ? '✓' : '✗'} al revés (${que}): altfin-mesas ${cazo ? 'falla' : r.st === 0 ? 'NO falló' : 'cayó sin decir qué: ' + r.txt.slice(-200)}`);
  if (cazo) bien++;
}
const limpia = correr().st === 0;
if (!limpia) console.log('  ✗ altfin-mesas no pasa con el código restaurado');
console.log(`\n${bien}/${casos.length} defectos cazados · prueba limpia después: ${limpia ? 1 : 0}/1`);
process.exit(bien === casos.length && limpia ? 0 : 1);
