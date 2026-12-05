// Prueba al revés del encargo 9w-12h1 (5 dic; auditorías 9w-12 del triángulo y de seguridad): la vuelta al origen de un Mandao se cobra a quien lo pidió
// y se le paga al repartidor (vueltaSeCobra); la vuelta del pedido que la base cancela al devolver la ida suelta lo retenido (vueltaCanceladaSeSuelta); lo
// pendiente nunca se marca «released» (soltarSegunEstado); quien pide no lleva lo suyo (repartidorNoTomaLoSuyo, 0288); y el webhook de Stripe lee con
// tope (cuerpoConTope). Solo textos (sin base): cada caso siembra el defecto de una clase cazada y su guardián lo caza ([guardián] en la salida); los
// controles no caen; cada archivo se restaura siempre y los guardianes quedan limpios. Lo que pasa con dinero, de punta a punta en pruebas/e2e/din9w12h1.cjs.
// Uso: node pruebas/alreves/alreves9w12h1.cjs
const ENT = require('../lib/entorno.cjs');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { archivoUltimaFn } = require('../lib/ultima-fn.cjs');
const R = ENT.RAIZ;
let bien = 0, total = 0;
const ok = (c, m) => { total++; if (c) { bien++; console.log(`  ✓ ${m}`); } else console.log(`  ✗ ${m}`); };

const AC = 'apps/web/app/repartidor/acciones.ts', MB = 'apps/web/lib/mandao-barrido.ts', RD = 'apps/web/lib/repartidor-dinero.ts', O = 'apps/web/lib/repartidor-ofertas.ts';
const SW = 'apps/web/app/api/stripe/webhook/route.ts';
const SU = archivoUltimaFn('despacho_es_suyo'), CA = archivoUltimaFn('despacho_candidatos'), AP = archivoUltimaFn('despacho_aceptar');
const casos = [
  // [guardián, qué se siembra, archivo, texto a cambiar, por qué, debe caer, (segundo texto, su cambio)]
  // (1) La vuelta se cobra y se paga.
  ['vueltaSeCobra', '«Nadie recibe» sin retener la vuelta', AC, '  if (r.ok && a === "returning") await retenerVuelta(String(tramo)).catch(() => "no");\n', '', true],
  ['vueltaSeCobra', '«Devuelto» sin cobrar la vuelta', AC, '  if (r.ok && a === "returned") await trasDevolver(String(tramo)).catch(() => undefined);\n', '', true],
  ['vueltaSeCobra', 'la vuelta se cobra DESPUÉS del asiento (el libro no la ve)', AC, '  if (r.ok && a === "returned") await trasDevolver(String(tramo)).catch(() => undefined);\n', '', true,
    'String((e as Error)?.message ?? e), String((e as Error)?.message ?? e)));\n', 'String((e as Error)?.message ?? e), String((e as Error)?.message ?? e)));\n  if (r.ok && a === "returned") await trasDevolver(String(tramo)).catch(() => undefined);\n'],
  ['vueltaSeCobra', 'la retención de la vuelta EN sesión (sin fuera: true)', MB, 'operacion: x.op, cliente: x.cliente, fuera: true })', 'operacion: x.op, cliente: x.cliente })', true],
  ['vueltaSeCobra', 'la vuelta a cargo de otro (no de quien pidió)', MB, 's.requested_by::text as uid, m.pm,', 'l.created_by::text as uid, m.pm,', true],
  ['vueltaSeCobra', 'una llave nueva en cada intento (cobro doble)', MB, 'const LLAVE_VUELTA = (t: string) => `mdo-vuelta:${t}`;', 'const LLAVE_VUELTA = (t: string) => `mdo-vuelta:${t}:${Date.now()}`;', true],
  ['vueltaSeCobra', 'lo que el banco pide verificar queda retenido colgado', MB, '    await RD.soltarCobro(r.cobro);\n', '', true],
  ['vueltaSeCobra', 'la cuenta en borrado sin alerta (el repartidor no cobra y nadie se entera)', MB, '  if (x.borrando) {\n    await alertaVuelta(', '  if (x.borrando) {\n    void alertaVuelta(', true],
  ['vueltaSeCobra', 'la vuelta cobrada a otro repartidor', MB, '\n  const r = await RD.cobrarTramo(c.id, c.drv);', '\n  const r = await RD.cobrarTramo(c.id, c.uid);', true],
  ['vueltaSeCobra', 'la vuelta cobrada antes del «Devuelto» (sin la foto)', MB, "c.status = 'held' and c.pi is not null and l.status = 'returned'`", "c.status = 'held' and c.pi is not null`", true],
  ['vueltaSeCobra', 'el barrido la cobra pero no la asienta', MB, 'if ((await cobrarVuelta(x.leg)) === "cobrada") await (await import("./repartidor-dinero")).asentarEntrega(x.leg);', 'await cobrarVuelta(x.leg);', true],
  ['vueltaSeCobra', 'el barrido pisa al toque en curso', MB, "where l.status in ('returning', 'returned') and l.status_at < now() - interval '2 minutes'", "where l.status in ('returning', 'returned') and l.status_at < now()", true],
  ['vueltaSeCobra', 'la vuelta que la consulta cerró fallida queda sin alerta (el repartidor no cobra y nadie se entera)', MB, '  await B.cada(VS, (x) => `vuelta sin alerta ${x.leg}`, (x) => alertaVuelta(x.leg, x.monto, x.ciudad,', '  await B.cada([] as typeof VS, (x) => `vuelta sin alerta ${x.leg}`, (x) => alertaVuelta(x.leg, x.monto, x.ciudad,', true],
  ['vueltaSeCobra', 'vuelve la vuelta por cobrarAlRepartidor (otro camino)', RD, 'export async function cobrarAlRepartidor(x: { tramo: string | number; clase: "cancel";', 'export async function cobrarAlRepartidor(x: { tramo: string | number; clase: "cancel" | "return";', true],
  // (2) La vuelta del pedido que la base cancela suelta lo retenido (D2).
  ['vueltaCanceladaSeSuelta', 'trasDevolver no suelta el tramo 2', MB, '  if (dos) { const O = await import("./repartidor-ofertas"); await O.soltarTramoConCandado(dos.id, { esperaMs: O.SOLTAR_ESPERA_WEB_MS }).catch(() => null); }\n', '', true],
  ['vueltaCanceladaSeSuelta', 'la red no mira las vueltas retenidas', RD, "c.kind in ('leg', 'tip', 'return') and ${SOLTAR_OTRA_VEZ_SQL}", "c.kind in ('leg', 'tip') and ${SOLTAR_OTRA_VEZ_SQL}", true],
  ['vueltaCanceladaSeSuelta', 'la red se mete con una cancelación a medias', RD, "        and not exists (select 1 from leg_charges k where k.leg_id = x.id and k.kind = 'cancel' and k.status in ('pending', 'held'))\n", '', true],
  ['vueltaCanceladaSeSuelta', 'la red pisa lo que acaba de pasar', RD, "where x.status = 'cancelled' and x.status_at < now() - interval '2 minutes'", "where x.status = 'cancelled'", true],
  ['vueltaCanceladaSeSuelta', 'el barrido de pagos sin la red', RD, '  await B.cada(canc, (x) => `cancelado ${x}`, (x) => soltarConCandado(x));\n', '', true],
  // (3) Lo pendiente nunca pasa a «released».
  ['soltarSegunEstado', 'SUELTO_SQL marca todo «released»', RD, "const SUELTO_SQL = `status = case when status = 'held' then 'released' else 'failed' end,", "const SUELTO_SQL = `status = 'released', status_x = case when status = 'held' then 'released' else 'failed' end,", true],
  ['soltarSegunEstado', 'sinRepartidorDetalle vuelve a «released» a ciegas', RD, "if (r.e === \"liberada\") { const u = await db().query(`update leg_charges set ${SUELTO_SQL} where id = $1::bigint and status in ('held', 'pending')`", "if (r.e === \"liberada\") { const u = await db().query(`update leg_charges set status = 'released' where id = $1::bigint and status in ('held', 'pending')`", true],
  ['soltarSegunEstado', 'otro sitio suelta lo pendiente', RD, "set status = 'released', failure_code = $2 where id = $1::bigint and status = 'held'`", "set status = 'released', failure_code = $2 where id = $1::bigint and status in ('held', 'pending')`", true],
  // (4) Quien pide no lleva lo suyo (0288).
  ['repartidorNoTomaLoSuyo', 'la rama de los cercanos sin la regla', CA, '           and not despacho_es_suyo(l.id, p.user_id)\n', '', true],
  ['repartidorNoTomaLoSuyo', 'la rama de quien llevó la ida sin la regla', CA, '       and not despacho_es_suyo(l.id, p.user_id)),\n  -- La reasignación directa', '       and true),\n  -- La reasignación directa', true],
  ['repartidorNoTomaLoSuyo', 'la reasignación directa sin la regla', CA, '       and not despacho_es_suyo(l.id, p.user_id)),\n  todos as (', '       and true),\n  todos as (', true],
  ['repartidorNoTomaLoSuyo', 'aceptar sin volver a mirar', AP, "  if d.kind = 'independent' and despacho_es_suyo(l.id, p_user) then raise exception 'despacho: ese envío es tuyo (no lo puedes llevar)'; end if;\n", '', true],
  ['repartidorNoTomaLoSuyo', 'aceptar lo mira solo para los fijos', AP, "if d.kind = 'independent' and despacho_es_suyo(l.id, p_user)", "if d.kind = 'fixed' and despacho_es_suyo(l.id, p_user)", true],
  ['repartidorNoTomaLoSuyo', 'una cuenta fusionada ya no es «la misma persona»', SU, 'cuenta_que_queda(p_user) = cuenta_que_queda(s.requested_by)', 'p_user = s.requested_by', true],
  ['repartidorNoTomaLoSuyo', 'la gente del negocio que lo pidió sí lo puede llevar', SU, '\n        or (s.business_id is not null and es_su_negocio(p_user, array[s.business_id]))', '', true],
  ['repartidorNoTomaLoSuyo', 'una migración posterior la deja en «nunca es suyo»', SU, '\ncommit;', "\ncreate or replace function despacho_es_suyo(p_leg bigint, p_user uuid) returns boolean language sql stable as $$ select false $$;\ncommit;", true],
  ['repartidorNoTomaLoSuyo', 'la pantalla sin palabras para el «no»', O, '  [/ese envío es tuyo/, "Ese envío es tuyo: no lo puedes llevar tú.", "That delivery is yours: you can\'t deliver it yourself."],\n', '', true],
  // (5) El webhook de Stripe con tope.
  ['cuerpoConTope', 'el webhook de Stripe vuelve a leer el cuerpo entero', SW, 'const cuerpo = await leerTexto(req, MAX);', 'const cuerpo = await req.text();', true],
  ['cuerpoConTope', 'el webhook de Stripe sin el 413', SW, '  if (cuerpo === null) return new NextResponse("grande", { status: 413 });\n', '', true],
  // Controles: no deben caer.
  ['vueltaSeCobra', 'control: otro texto en la alerta de la vuelta', MB, 'decide si se le paga con un ajuste.', 'decide si se le paga con un ajuste manual.', false],
  ['repartidorNoTomaLoSuyo', 'control: otro final del mensaje de la base', AP, "'despacho: ese envío es tuyo (no lo puedes llevar)'", "'despacho: ese envío es tuyo (no lo puedes llevar tú)'", false],
  ['soltarSegunEstado', 'control: otro código al soltar lo retenido', RD, "set status = 'released', failure_code = $2 where id = $1::bigint and status = 'held'`", "set status = 'released', failure_code = left($2, 60) where id = $1::bigint and status = 'held'`", false],
  ['vueltaCanceladaSeSuelta', 'control: otro tope de la red', RD, "      order by x.id limit 200`)).rows.map((x) => x.leg);\n}\n/* 9w-12h1 · Soltar UN cobro", "      order by x.id limit 100`)).rows.map((x) => x.leg);\n}\n/* 9w-12h1 · Soltar UN cobro", false],
];
const correr = (G) => {
  try { execSync(`node guardianes/run.mjs --solo ${G}`, { cwd: R, stdio: 'pipe' }); return [false, '']; }
  catch (e) { const l = String(e.stderr).split('\n').find((x) => x.trim().startsWith(`[${G}]`)) ?? ''; return [!!l, l]; }
};
function guardianes() {
  console.log('\nCada guardián caza su defecto');
  for (const [G, forma, f, a, b, debeCaer, a2, b2] of casos) {
    const ruta = path.join(R, f);
    const orig = fs.readFileSync(ruta, 'utf8');
    if (!orig.includes(a) || (a2 && !orig.includes(a2))) { total++; console.log(`  ✗ ${forma}: no encontré el texto a cambiar en ${f}: ${(orig.includes(a) ? a2 : a).slice(0, 70)}`); continue; }
    const sembrado = orig.replace(a, () => b);
    fs.writeFileSync(ruta, a2 ? sembrado.replace(a2, () => b2) : sembrado);
    let r; try { r = correr(G); } finally { fs.writeFileSync(ruta, orig); }
    ok(r[0] === debeCaer, `${G} ${debeCaer ? 'al revés' : 'no cae'} (${forma}, ${f.split('/').pop()})${r[1] ? ' → ' + r[1].trim().slice(0, 150) : ''}`);
  }
}
guardianes();
const limpio = require('../lib/alreves-fin.cjs')(R, { mostrar: true });
console.log(`\n${bien}/${total} casos como se esperaba · guardianes limpios después: ${limpio ? 'sí' : 'NO'}`);
if (bien !== total || !limpio) process.exit(1);
