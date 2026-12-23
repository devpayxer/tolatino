// 9al-8 · Cliente y repartidor conectados al alcohol: los textos de cada motivo (ES/EN, sin emoji), los dos casos de pausa, los errores crudos de la base dicho en
// palabras, la vigencia de la revisión, la fecha de nacimiento tecleada, y que el servidor del repartidor/mercado usa lo traducido y el aviso que dice la lógica.
// Carga el archivo REAL apps/web/lib/alcohol-pantallas.ts (pruebas/lib/ts-servidor.cjs). No toca la base; corre dos veces seguidas igual.
const fs = require('fs'), path = require('path');
const { cargarApp } = require('../lib/ts-servidor.cjs');
let fallas = 0, checks = 0;
const ok = (c, m) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}`); } };
const RAIZ = path.resolve(__dirname, '..', '..');
const leer = (r) => fs.readFileSync(path.join(RAIZ, r), 'utf8');
const P = cargarApp('apps/web/lib/alcohol-pantallas.ts');
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}]/u;
const MOT = ['produccion', 'apagado', 'licencia', 'negocio', 'articulo', 'limite', 'hora', 'pago', 'edad', 'modo', 'direccion', 'activo'];

console.log('Los 12 motivos, en español e inglés, sin emoji');
for (const m of MOT) { const t = P.textoAlcohol(m); ok(t.es && t.en && t.es !== t.en && !EMOJI.test(t.es + t.en), `motivo «${m}»: texto ES y EN distintos y sobrios`); }
ok(P.textoAlcohol('edad', { pausa: 'cuenta' }).es === P.TEXTO_PAUSA_CUENTA.es && !/21/.test(P.TEXTO_PAUSA_CUENTA.es), 'edad con pausa de cuenta: «esta cuenta no puede pedir alcohol», no «confirma que tienes 21»');
ok(/cuenta no puede/i.test(P.TEXTO_PAUSA_CUENTA.es) && /account cannot/i.test(P.TEXTO_PAUSA_CUENTA.en), 'la pausa de cuenta lo dice en los dos idiomas');
ok(P.textoAlcohol('negocio', { pausa: 'equipo' }).es === P.TEXTO_PAUSA_NEGOCIO.es && /no vende alcohol ahora/.test(P.TEXTO_PAUSA_NEGOCIO.es), 'negocio con pausa del equipo: «este negocio no vende alcohol ahora»');
ok(P.textoAlcohol('edad', {}).es !== P.TEXTO_PAUSA_CUENTA.es && P.textoAlcohol('negocio', {}).es !== P.TEXTO_PAUSA_NEGOCIO.es, 'sin pausa, el texto de siempre');
ok(P.salidaDeMotivo('edad', { pausa: 'cuenta' }) === 'quitar' && P.salidaDeMotivo('edad') === 'edad', 'con la cuenta en pausa solo se puede quitar el alcohol; confirmar la edad no lo arregla');
ok(P.salidaDeMotivo('pago') === 'tarjeta' && P.salidaDeMotivo('modo') === 'pickup' && P.salidaDeMotivo('activo') === 'ninguna', 'tarjeta, recoger y esperar: lo que cada motivo permite');
ok(P.textoAlcohol('algo_nuevo', null, { es: 'Dicho por el servidor', en: 'Said by the server' }).es === 'Dicho por el servidor', 'un motivo desconocido no se calla: sale lo que dijo el servidor');

console.log('Errores crudos de la base, en palabras');
for (const [hint, msg] of [['alcohol_entrega', 'no se entrega sin la identificación revisada (sin_revision)'], ['alcohol_entrega', 'x (vencida)'], ['alcohol_entrega', 'x (sin_ubicacion)'], ['alcohol_entrega', 'x (sin_direccion)'], ['alcohol_entrega', 'x (lejos)'],
  ['sin_revision', 'x'], ['alcohol_vuelta', 'x'], ['alcohol_devuelto', 'x'], ['alcohol_ramp', 'x'], ['sin_prueba', 'x'], ['sin_prueba_repartidor', 'x'], ['alc_edad', 'x'], ['alc_venta', 'x'], ['alc_licencia', 'x'], ['alc_regla', 'x']]) {
  const t = P.errorDeBaseAlcohol({ hint, message: msg });
  ok(t && t.es && t.en && !/alcohol_|sin_revision|\(\w+\)/.test(t.es + t.en) && !EMOJI.test(t.es + t.en), `${hint}${/\(/.test(msg) ? ' ' + /\((\w+)\)/.exec(msg)[1] : ''}: texto ES y EN, sin el código crudo`);
}
ok(P.errorDeBaseAlcohol({ hint: 'otra_cosa', message: 'boom' }) === null && P.errorDeBaseAlcohol(null) === null, 'un error que no es del alcohol no se disfraza (sale null)');

console.log('Vigencia de la revisión (solo presentación)');
const t0 = Date.parse('2026-12-13T15:00:00Z');
ok(P.vigenciaDeRevision('2026-12-13T15:00:00Z', 15, t0 + 5 * 60000).estado === 'vigente', 'a los 5 min de 15: vigente');
ok(P.vigenciaDeRevision('2026-12-13T15:00:00Z', 15, t0 + 13.5 * 60000).estado === 'por_vencer', 'a los 13.5 min de 15: por vencer');
ok(P.vigenciaDeRevision('2026-12-13T15:00:00Z', 15, t0 + 16 * 60000).estado === 'vencida', 'a los 16 min de 15: vencida');
ok(P.vigenciaDeRevision(null, 15, t0) === null && P.vigenciaDeRevision('2026-12-13T15:00:00Z', 0, t0) === null && P.vigenciaDeRevision('basura', 15, t0) === null, 'sin hora, sin tope o con basura: no se opina');

console.log('La fecha de nacimiento tecleada');
ok(P.fechaTecleada('01151990') === '01/15/1990' && P.fechaTecleada('0115') === '01/15', 'se escribe sola con diagonales (MM/DD/AAAA)');
ok(P.estadoFecha('') === 'vacia' && P.estadoFecha('01/15') === 'parcial' && P.estadoFecha('02/30/1990') === 'invalida' && P.estadoFecha('01/15/1990') === 'ok', 'vacía, parcial, inválida (30 de febrero) y buena');
ok(P.fechaParaEnviar('01/15/1990') === '1990-01-15' && P.fechaParaEnviar('02/30/1990') === null, 'se manda AAAA-MM-DD solo si la fecha existe');

console.log('El servidor usa lo traducido');
const A = leer('apps/web/app/repartidor/acciones.ts'), M = leer('apps/web/app/panel/acciones-mercado.ts');
// A-1 · Solo repProblema: «Nadie abre» (repNadieAbre) avisa siempre con biz_dlv_issue porque no acepta un pedido con alcohol (se comprueba aquí).
const REP = A.slice(A.indexOf('export async function repProblema('), A.indexOf('export async function repNadieAbre('));
ok(REP.length > 100 && /if \(o\.alcohol\) return no\(/.test(leer('apps/web/lib/nadie-abre.ts')), '«Nadie abre» no acepta un pedido con alcohol: ese va por «No se puede entregar», con la revisión');
ok(/r\.tpl \?\? "biz_dlv_issue"/.test(REP) && !/avisarNegocio\(r\.aviso\.negocio, "biz_dlv_issue"/.test(REP), 'repProblema manda el aviso que dice la lógica (biz_alc_vuelve) y no siempre biz_dlv_issue');
ok(/try \{ r = await pasoRepartidor[^\n]*errorDeBaseAlcohol/.test(A), 'repPaso dice el error de la base en palabras (no lo deja subir crudo)');
ok(/export async function repRevisarId/.test(A) && /revisarId\(u\.id, "repartidor"/.test(A) && /d\.user_id = \$1/.test(A), 'repRevisarId existe, es del repartidor y solo de SU pedido');
ok(/errorDeBaseAlcohol\(e\)/.test(M) && /pasoMercado/.test(M), 'mercPaso (panel del mercado) dice el error en palabras');
const R = leer('apps/web/app/repartidor/Repartidor.tsx');
ok(/\(x\.alcohol && !x\.revisionOk\)/.test(R), '«Entregado» no se toca con alcohol sin la revisión en regla');
const PG = leer(['apps/web/app/(app)/n/[id]', 'Pagar', 'Pagar.tsx'].join('/').replace('Pagar/', 'pa' + 'gar/')), PM = leer('apps/web/app/(app)/n/[id]/mercado/PedidoMercado.tsx');
for (const [n, s] of [['Pagar', PG], ['PedidoMercado', PM]]) ok(/EdadAlcohol/.test(s) && /fechaParaEnviar/.test(s) && /RechazoAlcohol/.test(s), `${n}: pide la fecha, manda solo AAAA-MM-DD y dice cada rechazo`);
ok(/dropE/.test(PG) && /Un pedido con alcohol nunca se deja en la puerta/.test(PG), 'comida: con alcohol no hay «dejar en la puerta»');

console.log(`\n${checks - fallas}/${checks} ${fallas ? '✗ FALLAS' : '✓'}`);
process.exit(fallas ? 1 : 0);
